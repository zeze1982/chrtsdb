import Database from '@tauri-apps/plugin-sql';
import { fetch } from '@tauri-apps/plugin-http';
import { writeFile, readFile, exists, mkdir, remove, readDir } from '@tauri-apps/plugin-fs';
import { open, ask } from '@tauri-apps/plugin-dialog';
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const GITHUB_DB_URL = "https://github.com/zeze1982/chrtsdb/releases/download/v1.0/charts.db";

const translations: any = {
    es: { search_title: "BUSCAR ICAO", search_placeholder: "Ej. SBGR", search_btn: "Buscar", download_btn: "Descargar", loading_charts: "Cargando cartas...", fav_empty: "No hay favoritos guardados.", fav_add: "Añadir a Favoritos", fav_remove: "Quitar de Favoritos", setting_lang: "Idioma:", setting_folder: "Carpeta de descargas:", setting_mobile: "En móviles se usa el almacenamiento interno.", setting_airac: "Versión AIRAC:", setting_update: "Actualizar Base de Datos", setting_dl_all: "Descargar Todo Brasil", setting_clear: "Borrar cartas y base de datos", setting_sim_1: "⚠️ SOLO PARA USO EN SIMULADORES DE VUELO", setting_sim_2: "NOT FOR REAL WORLD NAVIGATION", viewer_select: "Selecciona una carta", viewer_fit: "Ajustar", viewer_placeholder: "Visor de Cartas", downloading: "Descargando..." },
    pt: { search_title: "BUSCAR ICAO", search_placeholder: "Ex. SBGR", search_btn: "Pesquisar", download_btn: "Baixar", loading_charts: "Carregando cartas...", fav_empty: "Não há favoritos salvos.", fav_add: "Adicionar aos Favoritos", fav_remove: "Remover dos Favoritos", setting_lang: "Idioma:", setting_folder: "Pasta de downloads:", setting_mobile: "Em dispositivos móveis, usa o armazenamento interno.", setting_airac: "Versão AIRAC:", setting_update: "Atualizar Base de Dados", setting_dl_all: "Baixar Todo o Brasil", setting_clear: "Apagar cartas e base de dados", setting_sim_1: "⚠️ APENAS PARA USO EM SIMULADORES DE VOO", setting_sim_2: "NÃO PARA NAVEGAÇÃO NO MUNDO REAL", viewer_select: "Selecione uma carta", viewer_fit: "Ajustar", viewer_placeholder: "Visualizador de Cartas", downloading: "Baixando..." },
    en: { search_title: "SEARCH ICAO", search_placeholder: "Ex. SBGR", search_btn: "Search", download_btn: "Download", loading_charts: "Loading charts...", fav_empty: "No saved favorites.", fav_add: "Add to Favorites", fav_remove: "Remove from Favorites", setting_lang: "Language:", setting_folder: "Download folder:", setting_mobile: "On mobile, internal storage is used.", setting_airac: "AIRAC Version:", setting_update: "Update Database", setting_dl_all: "Download All Brazil", setting_clear: "Delete charts and database", setting_sim_1: "⚠️ FOR FLIGHT SIMULATOR USE ONLY", setting_sim_2: "NOT FOR REAL WORLD NAVIGATION", viewer_select: "Select a chart", viewer_fit: "Fit", viewer_placeholder: "Chart Viewer", downloading: "Downloading..." }
};

window.addEventListener('DOMContentLoaded', async () => {
    const railBtnCharts = document.getElementById('rail-btn-charts') as HTMLButtonElement;
    const railBtnFavorites = document.getElementById('rail-btn-favorites') as HTMLButtonElement;
    const railBtnSettings = document.getElementById('rail-btn-settings') as HTMLButtonElement;
    const sidebarPanel = document.getElementById('sidebar-panel') as HTMLDivElement;
    const panelTitle = document.getElementById('panel-title') as HTMLHeadingElement;
    const panelCharts = document.getElementById('panel-charts') as HTMLDivElement;
    const panelFavorites = document.getElementById('panel-favorites') as HTMLDivElement;
    const panelSettings = document.getElementById('panel-settings') as HTMLDivElement;
    const btnClosePanel = document.getElementById('btn-close-panel') as HTMLButtonElement;

    const btnSearch = document.getElementById('btn-search') as HTMLButtonElement;
    const inputIcao = document.getElementById('icao-input') as HTMLInputElement;
    const icaoList = document.getElementById('icao-list') as HTMLUListElement;
    const favList = document.getElementById('fav-list') as HTMLUListElement;
    
    const airportDetails = document.getElementById('airport-details') as HTMLDivElement;
    const airportTitle = document.getElementById('airport-title') as HTMLHeadingElement;
    const tabsContainer = document.getElementById('tabs-container') as HTMLDivElement;
    const chartList = document.getElementById('chart-list') as HTMLUListElement;
    
    const viewerCanvas = document.getElementById('viewer-canvas') as HTMLDivElement;
    const pdfRender = document.getElementById('pdf-render') as HTMLCanvasElement;
    const viewerPlaceholder = document.getElementById('viewer-placeholder') as HTMLDivElement;
    
    const btnZoomIn = document.getElementById('btn-zoom-in') as HTMLButtonElement;
    const btnZoomOut = document.getElementById('btn-zoom-out') as HTMLButtonElement;
    const btnRotateLeft = document.getElementById('btn-rotate-left') as HTMLButtonElement;
    const btnRotateRight = document.getElementById('btn-rotate-right') as HTMLButtonElement;
    const btnFit = document.getElementById('btn-fit') as HTMLButtonElement;
    const rotationDisplay = document.getElementById('rotation-display') as HTMLSpanElement;
    
    const pageControls = document.getElementById('page-controls') as HTMLDivElement;
    const btnPrevPage = document.getElementById('btn-prev-page') as HTMLButtonElement;
    const btnNextPage = document.getElementById('btn-next-page') as HTMLButtonElement;
    const pageInfo = document.getElementById('page-info') as HTMLSpanElement;

    const downloadPathInput = document.getElementById('download-path-input') as HTMLInputElement;
    const btnSelectFolder = document.getElementById('btn-select-folder') as HTMLButtonElement;
    const btnResetFolder = document.getElementById('btn-reset-folder') as HTMLButtonElement;
    const mobileWarning = document.getElementById('mobile-warning') as HTMLElement;
    const btnClearData = document.getElementById('btn-clear-data') as HTMLButtonElement;
    const btnUpdateDb = document.getElementById('btn-update-db') as HTMLButtonElement;
    const langSelect = document.getElementById('lang-select') as HTMLSelectElement;
    
    const btnDownloadAll = document.getElementById('btn-download-all') as HTMLButtonElement;
    const btnDownloadAirport = document.getElementById('btn-download-airport') as HTMLButtonElement;
    const downloadOverlay = document.getElementById('download-overlay') as HTMLDivElement;
    const downloadText = document.getElementById('download-text') as HTMLSpanElement;
    const downloadPercentage = document.getElementById('download-percentage') as HTMLSpanElement;
    const downloadBar = document.getElementById('download-bar') as HTMLDivElement;

    const contextMenu = document.getElementById('context-menu') as HTMLDivElement;
    const ctxFavAction = document.getElementById('ctx-fav-action') as HTMLDivElement;

    let currentLang = localStorage.getItem('appLang') || 'es';
    let currentFilter = "ALL";
    let currentCharts: any[] = [];
    let airportCharts: any[] = [];
    let allIcaos: string[] = [];
    let db: Database | null = null;
    let dbPath = "";

    let favorites: string[] = JSON.parse(localStorage.getItem('favorites') || '[]');
    let contextMenuTargetIcao = "";

    let pdfDoc: any = null;
    let currentScale = 1.5;
    let currentRotation = 0;
    let currentPageNum = 1;
    let totalPages = 1;
    let isImage = false;
    let imageElement: HTMLImageElement | null = null;

    let customDownloadPath = localStorage.getItem('customDownloadPath');
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

    if (isMobile) {
        btnSelectFolder.style.display = 'none';
        btnResetFolder.style.display = 'none';
        mobileWarning.style.display = 'block';
        downloadPathInput.placeholder = "Internal Storage";
    } else if (customDownloadPath) {
        downloadPathInput.value = customDownloadPath;
    }

    function translatePage(lang: string) {
        const dict = translations[lang] || translations['es'];
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            if (key && dict[key]) el.textContent = dict[key];
        });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            const key = el.getAttribute('data-i18n-placeholder');
            if (key && dict[key]) (el as HTMLInputElement).placeholder = dict[key];
        });
        if (ctxFavAction) {
            ctxFavAction.textContent = favorites.includes(contextMenuTargetIcao) ? dict.fav_remove : dict.fav_add;
        }
        if (railBtnFavorites.classList.contains('active')) {
            panelTitle.textContent = lang === 'es' ? 'FAVORITOS' : (lang === 'pt' ? 'FAVORITOS' : 'FAVORITES');
        } else if (railBtnSettings.classList.contains('active')) {
            panelTitle.textContent = lang === 'es' ? 'AJUSTES' : (lang === 'pt' ? 'CONFIGURAÇÕES' : 'SETTINGS');
        } else {
            panelTitle.textContent = dict.search_title;
        }
    }

    langSelect.value = currentLang;
    translatePage(currentLang);

    langSelect.addEventListener('change', (e) => {
        currentLang = (e.target as HTMLSelectElement).value;
        localStorage.setItem('appLang', currentLang);
        translatePage(currentLang);
        renderFavoritesList();
    });

    function switchPanel(activeBtn: HTMLButtonElement, titleKey: string, panelToShow: HTMLElement) {
        railBtnCharts.classList.remove('active');
        railBtnFavorites.classList.remove('active');
        railBtnSettings.classList.remove('active');
        activeBtn.classList.add('active');

        panelCharts.style.display = 'none';
        panelFavorites.style.display = 'none';
        panelSettings.style.display = 'none';
        panelToShow.style.display = 'block';

        if (titleKey === 'fav') {
            panelTitle.textContent = currentLang === 'es' ? 'FAVORITOS' : (currentLang === 'pt' ? 'FAVORITOS' : 'FAVORITES');
        } else if (titleKey === 'set') {
            panelTitle.textContent = currentLang === 'es' ? 'AJUSTES' : (currentLang === 'pt' ? 'CONFIGURAÇÕES' : 'SETTINGS');
        } else {
            panelTitle.textContent = translations[currentLang].search_title;
        }
        
        sidebarPanel.classList.remove('hidden');
    }

    railBtnCharts.addEventListener('click', () => switchPanel(railBtnCharts, 'chart', panelCharts));
    railBtnFavorites.addEventListener('click', () => switchPanel(railBtnFavorites, 'fav', panelFavorites));
    railBtnSettings.addEventListener('click', () => switchPanel(railBtnSettings, 'set', panelSettings));

    btnClosePanel.addEventListener('click', () => {
        sidebarPanel.classList.add('hidden');
    });

    function toggleFavorite(icao: string) {
        if (favorites.includes(icao)) {
            favorites = favorites.filter(f => f !== icao);
        } else {
            favorites.push(icao);
        }
        localStorage.setItem('favorites', JSON.stringify(favorites));
        contextMenu.style.display = 'none';
        renderFavoritesList();
        renderIcaoList(inputIcao.value); 
    }

    function renderFavoritesList() {
        favList.innerHTML = '';
        if (favorites.length === 0) {
            favList.innerHTML = `<li class="icao-item" style="color: #94A3B8; cursor: default; justify-content: center;">${translations[currentLang].fav_empty}</li>`;
            return;
        }
        favorites.forEach(icao => {
            const li = document.createElement('li');
            li.className = 'icao-item';
            const spanText = document.createElement('span');
            spanText.textContent = icao;
            spanText.style.flex = "1";
            li.appendChild(spanText);
            li.onclick = () => {
                inputIcao.value = icao;
                loadAirport(icao);
                switchPanel(railBtnCharts, 'chart', panelCharts);
            };
            li.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                contextMenuTargetIcao = icao;
                contextMenu.style.display = 'block';
                contextMenu.style.left = e.pageX + 'px';
                contextMenu.style.top = e.pageY + 'px';
                ctxFavAction.textContent = translations[currentLang].fav_remove;
            });
            favList.appendChild(li);
        });
    }

    document.addEventListener('click', () => { contextMenu.style.display = 'none'; });
    viewerCanvas.addEventListener('click', () => { contextMenu.style.display = 'none'; });
    ctxFavAction.addEventListener('click', () => toggleFavorite(contextMenuTargetIcao));

    function renderIcaoList(filter: string = '') {
        icaoList.innerHTML = '';
        const f = filter.trim().toUpperCase();
        const filtered = allIcaos.filter(icao => icao.includes(f));
        filtered.forEach(icao => {
            const li = document.createElement('li');
            li.className = 'icao-item';
            const spanText = document.createElement('span');
            spanText.textContent = icao;
            spanText.style.flex = "1";
            const starBtn = document.createElement('button');
            const isFav = favorites.includes(icao);
            starBtn.className = `fav-star ${isFav ? 'active' : ''}`;
            starBtn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>`;
            starBtn.onclick = (e) => { e.stopPropagation(); toggleFavorite(icao); };
            li.appendChild(spanText);
            li.appendChild(starBtn);
            li.onclick = () => { inputIcao.value = icao; loadAirport(icao); };
            li.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                contextMenuTargetIcao = icao;
                contextMenu.style.display = 'block';
                contextMenu.style.left = e.pageX + 'px';
                contextMenu.style.top = e.pageY + 'px';
                ctxFavAction.textContent = favorites.includes(icao) ? translations[currentLang].fav_remove : translations[currentLang].fav_add;
            });
            icaoList.appendChild(li);
        });
    }

    async function renderViewer() {
        if (isImage && imageElement) {
            imageElement.style.transform = `scale(${currentScale}) rotate(${currentRotation}deg)`;
            rotationDisplay.textContent = `${currentRotation}\u00B0`;
            return;
        }
        if (!pdfDoc) return;
        try {
            const page = await pdfDoc.getPage(currentPageNum);
            const viewport = page.getViewport({ scale: currentScale, rotation: currentRotation });
            const context = pdfRender.getContext('2d');
            if (!context) return;
            pdfRender.width = viewport.width;
            pdfRender.height = viewport.height;
            const renderContext = { canvasContext: context, viewport: viewport };
            await page.render(renderContext).promise;
            rotationDisplay.textContent = `${currentRotation}\u00B0`;
        } catch (error) { console.error("Error al renderizar:", error); }
    }

    async function cargarCarta(chart: any) {
        const titleEl = document.getElementById('current-chart-title');
        if (titleEl) titleEl.textContent = chart.name;
        viewerPlaceholder.style.display = 'flex';
        viewerPlaceholder.innerHTML = '<p>Loading...</p>';
        pdfRender.style.display = 'none';
        pageControls.style.display = 'none';
        if (imageElement) { imageElement.remove(); imageElement = null; }
        
        try {
            if (!chart.url) throw new Error("URL vacía en la base de datos.");
            const fileInfo = getFilePath(chart.id);
            
            // SOLUCIÓN: Asegurar que la carpeta correcta (personalizada o por defecto) exista
            if (customDownloadPath && !isMobile) {
                if (!(await exists(customDownloadPath))) await mkdir(customDownloadPath, { recursive: true });
            } else {
                const baseFolder = dbPath.substring(0, dbPath.lastIndexOf('/'));
                if (!(await exists(`${baseFolder}/charts`))) await mkdir(`${baseFolder}/charts`, { recursive: true });
            }

            let fileData: Uint8Array;
            if (await exists(fileInfo.path)) {
                fileData = await readFile(fileInfo.path);
            } else {
                const response = await fetch(chart.url, { headers: { "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0" } });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const arrayBuffer = await response.arrayBuffer();
                fileData = new Uint8Array(arrayBuffer);
                await writeFile(fileInfo.path, fileData);
            }
            const isPdf = fileData.length > 4 && fileData[0] === 0x25 && fileData[1] === 0x50 && fileData[2] === 0x44 && fileData[3] === 0x46;
            viewerPlaceholder.style.display = 'none';
            
            if (isPdf) {
                isImage = false;
                pdfRender.style.display = 'block';
                const loadingTask = pdfjsLib.getDocument({ data: fileData });
                pdfDoc = await loadingTask.promise;
                totalPages = pdfDoc.numPages;
                currentPageNum = 1;
                pageInfo.textContent = `${currentPageNum} / ${totalPages}`;
                if (totalPages > 1) pageControls.style.display = 'flex';
                currentScale = 1.5;
                currentRotation = 0;
                await renderViewer();
            } else {
                isImage = true;
                pdfDoc = null;
                const blobUrl = URL.createObjectURL(new Blob([fileData], { type: 'image/jpeg' }));
                imageElement = document.createElement('img');
                imageElement.src = blobUrl;
                imageElement.style.transformOrigin = 'center center';
                imageElement.style.transition = 'transform 0.2s';
                viewerCanvas.appendChild(imageElement);
                currentScale = 1;
                currentRotation = 0;
                await renderViewer();
            }
        } catch (err: any) {
            console.error(err);
            // SOLUCIÓN: Mostrar el error real de Tauri en lugar de "undefined"
            const errorMsg = err?.message || err?.toString() || JSON.stringify(err) || "Error desconocido al cargar la carta";
            viewerPlaceholder.style.display = 'flex';
            viewerPlaceholder.innerHTML = `<p style="color: red; text-align: center; padding: 20px;">Error: ${errorMsg}</p>`;
        }
    }

    btnPrevPage.addEventListener('click', () => { if (currentPageNum > 1) { currentPageNum--; pageInfo.textContent = `${currentPageNum} / ${totalPages}`; renderViewer(); } });
    btnNextPage.addEventListener('click', () => { if (currentPageNum < totalPages) { currentPageNum++; pageInfo.textContent = `${currentPageNum} / ${totalPages}`; renderViewer(); } });
    btnZoomIn.addEventListener('click', () => { currentScale += 0.25; renderViewer(); });
    btnZoomOut.addEventListener('click', () => { if (currentScale > 0.25) currentScale -= 0.25; renderViewer(); });
    btnRotateLeft.addEventListener('click', () => { currentRotation = (currentRotation - 90) % 360; if (currentRotation < 0) currentRotation += 360; renderViewer(); });
    btnRotateRight.addEventListener('click', () => { currentRotation = (currentRotation + 90) % 360; renderViewer(); });
    btnFit.addEventListener('click', () => { if (!pdfDoc && !imageElement) return; currentScale = 1.0; currentRotation = 0; renderViewer(); });

    let wheelTimeout: any = null;
    viewerCanvas.addEventListener('wheel', (e) => {
        e.preventDefault(); 
        if (pdfDoc || imageElement) {
            if (e.deltaY < 0) { if (currentScale < 6.0) currentScale += 0.15; }
            else { if (currentScale > 0.25) currentScale -= 0.15; }
            if (wheelTimeout) clearTimeout(wheelTimeout);
            wheelTimeout = setTimeout(() => { renderViewer(); }, 100); 
        }
    });

    async function inicializarDB() {
        try {
            let baseDir = await invoke<string>('get_current_dir');
            baseDir = baseDir.replace(/\\/g, '/');
            if (baseDir.endsWith('/src-tauri')) {
                const projectRoot = baseDir.replace(/\/src-tauri$/, '');
                dbPath = projectRoot + '/charts.db';
            } else {
                dbPath = baseDir + '/charts.db';
            }

            if (!(await exists(dbPath))) {
                downloadOverlay.style.display = 'flex';
                downloadText.textContent = translations[currentLang].downloading;
                const response = await fetch(GITHUB_DB_URL);
                if (!response.ok) throw new Error(`HTTP ${response.status}. Repositorio privado.`);
                const arrayBuffer = await response.arrayBuffer();
                await writeFile(dbPath, new Uint8Array(arrayBuffer));
                downloadOverlay.style.display = 'none';
            }

            db = await Database.load('sqlite:' + dbPath);
            
            let airacVersion = "Unknown";
            try {
                const configRes = await db.select<{value: string}[]>("SELECT value FROM config WHERE key = 'airac'");
                if (configRes.length > 0) airacVersion = configRes[0].value;
            } catch (e) {
                console.warn("La tabla config no existe aún.");
            }

            document.getElementById('airac-badge')!.textContent = `AIRAC ${airacVersion}`;
            await getCurrentWindow().setTitle(`AeroCartas - AIRAC ${airacVersion}`);

            const res = await db.select<{icao: string}[]>("SELECT DISTINCT icao FROM cartas ORDER BY icao ASC");
            allIcaos = res.map(r => r.icao);
            renderIcaoList();
            renderFavoritesList();
        } catch (error: any) {
            console.error("Error al inicializar la BD:", error);
            alert(`Error DB:\n${error.message}`);
            downloadOverlay.style.display = 'none';
        }
    }

    await inicializarDB();

    inputIcao.addEventListener('input', () => {
        const val = inputIcao.value.trim();
        renderIcaoList(val);
        if (val === '') {
            airportDetails.style.display = 'none';
            chartList.innerHTML = '';
            tabsContainer.innerHTML = '';
            airportCharts = [];
            currentCharts = [];
            pageControls.style.display = 'none';
            const titleEl = document.getElementById('current-chart-title');
            if (titleEl) titleEl.textContent = translations[currentLang].viewer_select;
            viewerPlaceholder.style.display = 'flex';
            viewerPlaceholder.innerHTML = `<p>${translations[currentLang].viewer_placeholder}</p>`;
            pdfRender.style.display = 'none';
            if (imageElement) { imageElement.remove(); imageElement = null; }
            pdfDoc = null;
        }
    });

    tabsContainer.addEventListener('wheel', (e) => { e.preventDefault(); tabsContainer.scrollLeft += e.deltaY; });

    function renderTabs() {
        tabsContainer.innerHTML = ''; 
        const types = ["ALL", ...new Set(currentCharts.map(c => c.type))];
        types.forEach(type => {
            const btn = document.createElement('button');
            btn.className = `tab ${type === currentFilter ? 'active' : ''}`;
            btn.textContent = type;
            btn.onclick = () => { currentFilter = type; renderTabs(); renderCharts(); };
            tabsContainer.appendChild(btn);
        });
    }

    function getFilePath(chartId: string) {
        if (customDownloadPath && !isMobile) {
            return { path: `${customDownloadPath}/${chartId}.bin`, options: {} };
        } else {
            const baseFolder = dbPath.substring(0, dbPath.lastIndexOf('/'));
            return { path: `${baseFolder}/charts/${chartId}.bin`, options: {} };
        }
    }

    function renderCharts() {
        chartList.innerHTML = ''; 
        const filtered = currentFilter === "ALL" ? currentCharts : currentCharts.filter(c => c.type === currentFilter);
        filtered.forEach(chart => {
            const li = document.createElement('li');
            li.className = 'chart-item';
            li.textContent = chart.name;
            li.onclick = () => cargarCarta(chart);
            chartList.appendChild(li);
        });
    }

    async function loadAirport(query: string) {
        if (!query || !db) return;
        airportDetails.style.display = 'block';
        airportTitle.textContent = `${query} (Buscando...)`;
        chartList.innerHTML = `<li class="chart-item">${translations[currentLang].loading_charts}</li>`;
        try {
            const result = await db.select<any[]>("SELECT id, icao, tipo, nombre, url_descarga FROM cartas WHERE icao = $1 ORDER BY nombre ASC", [query]);
            if (result.length > 0) {
                airportTitle.textContent = `${query} (${result.length} charts)`;
                airportCharts = result.map(row => ({ id: row.id, name: row.nombre, type: row.tipo, url: row.url_descarga }));
                currentCharts = [...airportCharts];
                currentFilter = "ALL";
                renderTabs();
                renderCharts();
            } else {
                airportTitle.textContent = `${query} (Sin resultados)`;
                chartList.innerHTML = '<li class="chart-item" style="color: #d9534f;">ICAO not found or no charts available.</li>';
                tabsContainer.innerHTML = '';
                airportCharts = [];
            }
        } catch (err) {
            console.error("Error en la consulta:", err);
            chartList.innerHTML = '<li class="chart-item" style="color:red;">Error DB.</li>';
        }
    }

    btnSearch.addEventListener('click', () => loadAirport(inputIcao.value.trim().toUpperCase()));

    btnSelectFolder.addEventListener('click', async () => {
        try {
            const selected = await open({ directory: true, multiple: false, title: 'Selecciona carpeta' });
            if (selected && typeof selected === 'string') {
                customDownloadPath = selected;
                localStorage.setItem('customDownloadPath', customDownloadPath);
                downloadPathInput.value = customDownloadPath;
            }
        } catch (e) { console.error(e); }
    });

    btnResetFolder.addEventListener('click', () => {
        customDownloadPath = null;
        localStorage.removeItem('customDownloadPath');
        downloadPathInput.value = "";
        downloadPathInput.placeholder = "Carpeta del programa";
    });

    btnUpdateDb.addEventListener('click', async () => {
        const confirmacion = await ask("Esto descargara la ultima version de la base de datos. Deseas continuar?", { title: 'Actualizar DB', kind: 'warning' });
        if (!confirmacion) return;
        try {
            if (db) { await db.close(); db = null; }
            if (await exists(dbPath)) await remove(dbPath);
            window.location.reload();
        } catch (error: any) {
            console.error("Error al actualizar BD:", error);
            alert(`Error al actualizar: ${error?.toString() || JSON.stringify(error)}`);
        }
    });

    btnClearData.addEventListener('click', async () => {
        const confirmacion = await ask("Estas seguro de que quieres borrar TODAS las cartas descargadas y la base de datos?", { title: 'Borrar Datos', kind: 'error' });
        if (!confirmacion) return;
        try {
            if (db) { await db.close(); db = null; }
            const baseFolder = dbPath.substring(0, dbPath.lastIndexOf('/'));
            const chartsFolder = `${baseFolder}/charts`;
            if (await exists(dbPath)) await remove(dbPath);
            if (await exists(chartsFolder)) await remove(chartsFolder, { recursive: true });
            if (customDownloadPath && await exists(customDownloadPath)) {
                 const customFiles = await readDir(customDownloadPath);
                 for (const file of customFiles) {
                     if (file.name?.endsWith('.bin')) await remove(`${customDownloadPath}/${file.name}`);
                 }
            }
            window.location.reload();
        } catch (error: any) {
            console.error("Error al limpiar:", error);
            alert(`Error al limpiar: ${error?.toString() || JSON.stringify(error)}`);
        }
    });

    async function iniciarDescarga(cartas: any[], nombreDestino: string) {
        if (!cartas || cartas.length === 0) { alert("No hay cartas."); return; }
        btnDownloadAll.disabled = true;
        btnDownloadAirport.disabled = true;
        downloadOverlay.style.display = 'flex';
        downloadText.textContent = `${translations[currentLang].downloading} ${nombreDestino}...`;
        downloadPercentage.textContent = "0%";
        downloadBar.style.width = "0%";
        try {
            const total = cartas.length;
            let descargadas = 0;
            let errores = 0;
            const idsError: string[] = [];
            const baseFolder = dbPath.substring(0, dbPath.lastIndexOf('/'));
            if (customDownloadPath && !isMobile) {
                if (!(await exists(customDownloadPath))) await mkdir(customDownloadPath, { recursive: true });
            } else {
                if (!(await exists(`${baseFolder}/charts`))) await mkdir(`${baseFolder}/charts`, { recursive: true });
            }
            for (let i = 0; i < total; i++) {
                const carta = cartas[i];
                const fileInfo = getFilePath(carta.id);
                if (!(await exists(fileInfo.path))) {
                    try {
                        if (!carta.url) throw new Error("Sin URL");
                        const response = await fetch(carta.url, { headers: { "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0" } });
                        if (response.ok) {
                            const arrayBuffer = await response.arrayBuffer();
                            await writeFile(fileInfo.path, new Uint8Array(arrayBuffer));
                            descargadas++;
                        } else { errores++; idsError.push(carta.id); }
                    } catch (err) { errores++; idsError.push(carta.id); }
                }
                const porcentaje = Math.round(((i + 1) / total) * 100);
                downloadPercentage.textContent = `${porcentaje}%`;
                downloadBar.style.width = `${porcentaje}%`;
                await new Promise(resolve => setTimeout(resolve, 10));
            }
            downloadOverlay.style.display = 'none';
            if (idsError.length > 0) console.warn("Cartas que fallaron:", idsError);
            alert(`Done: ${nombreDestino}\nNew: ${descargadas}\nExisted: ${total - descargadas - errores}\nErrors: ${errores}`);
        } catch (error) {
            console.error("Error en descarga:", error);
            alert("Error in download.");
            downloadOverlay.style.display = 'none';
        } finally {
            btnDownloadAll.disabled = false;
            btnDownloadAirport.disabled = false;
        }
    }

    btnDownloadAirport.addEventListener('click', async () => {
        if (confirm(`Download charts for ${inputIcao.value.trim().toUpperCase()}?`)) {
            await iniciarDescarga(airportCharts, `airport ${inputIcao.value.trim().toUpperCase()}`);
        }
    });

    btnDownloadAll.addEventListener('click', async () => {
        if (!db) return;
        if (!confirm("Download ALL Brazil charts? This may take several minutes.")) return;
        try {
            const todasLasCartas = await db.select<any[]>("SELECT id, url_descarga FROM cartas WHERE url_descarga IS NOT NULL AND url_descarga != ''");
            await iniciarDescarga(todasLasCartas.map(row => ({ id: row.id, url: row.url_descarga })), "All Brazil");
        } catch (error) { console.error(error); }
    });
});