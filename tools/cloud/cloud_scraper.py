import os
import urllib.request
import xml.etree.ElementTree as ET
import sqlite3
import ssl
import sys
import base64
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad

# CLAVE SECRETA (Debe tener exactamente 32 caracteres)
SECRET_KEY = b'AeroCartasSecretKey2026123456789'

def encrypt_url(url):
    cipher = AES.new(SECRET_KEY, AES.MODE_ECB)
    padded_data = pad(url.encode('utf-8'), AES.block_size)
    encrypted_bytes = cipher.encrypt(padded_data)
    return base64.b64encode(encrypted_bytes).decode('utf-8')

def generar_db():
    api_key = os.environ.get('DECEA_API_KEY')
    api_pass = os.environ.get('DECEA_API_PASS')

    if not api_key or not api_pass:
        print("ERROR: Faltan las credenciales DECEA_API_KEY o DECEA_API_PASS en el entorno.")
        sys.exit(1)

    url = f"https://api.decea.mil.br/aisweb/?apiKey={api_key}&apiPass={api_pass}&area=cartas"
    print(f"Conectando a la API del DECEA...")

    try:
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE

        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=30, context=ctx) as response:
            xml_data = response.read()

        print("Datos recibidos. Procesando XML...")
        root_xml = ET.fromstring(xml_data)
        cartas_node = root_xml.find('cartas')
        
        airac_version = cartas_node.attrib.get('emenda', 'Desconocida')
        items = cartas_node.findall('item')
        total_cartas = len(items)

        print(f"Generando base de datos con {total_cartas} cartas (AIRAC: {airac_version})...")

        db_path = 'charts.db'
        if os.path.exists(db_path):
            os.remove(db_path)

        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()

        cursor.execute('''
            CREATE TABLE cartas (
                id TEXT PRIMARY KEY,
                icao TEXT,
                tipo TEXT,
                nombre TEXT,
                fecha_airac TEXT,
                url_descarga TEXT
            )
        ''')
        cursor.execute('''
            CREATE TABLE config (
                key TEXT PRIMARY KEY,
                value TEXT
            )
        ''')

        cursor.execute("INSERT INTO config (key, value) VALUES ('airac', ?)", (airac_version,))

        for item in items:
            c_id = item.findtext('id', '')
            c_icao = item.findtext('IcaoCode', '')
            c_tipo = item.findtext('tipo', '')
            c_nombre = item.findtext('nome', '').strip()
            c_fecha = item.findtext('dt', '')
            
            # Obtener enlace original (con la API Key incluida) y encriptarlo
            raw_link = item.findtext('link', '').replace('&amp;', '&')
            encrypted_link = encrypt_url(raw_link)

            cursor.execute('''
                INSERT OR REPLACE INTO cartas (id, icao, tipo, nombre, fecha_airac, url_descarga)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', (c_id, c_icao, c_tipo, c_nombre, c_fecha, encrypted_link))

        conn.commit()
        conn.close()
        
        with open('airac_date.txt', 'w') as f:
            f.write(airac_version)

        print(f"Â¡Ã‰xito! Base de datos generada con AIRAC {airac_version} y enlaces encriptados.")

    except Exception as e:
        print(f"ERROR durante el proceso: {str(e)}")
        sys.exit(1)

if __name__ == "__main__":
    generar_db()