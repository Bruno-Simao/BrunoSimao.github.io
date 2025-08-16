// Copyright (c) 2025 Bruno Simão de Almeida
// Esta extensão é licenciada sob a licença GPLv3.
// Consulte o arquivo LICENSE para mais detalhes.

let vlibrasPopup = undefined;

chrome.runtime.onInstalled.addListener((details) => {
    // Cria o item de menu pai para a auditoria principal
    chrome.contextMenus.create({
        id: "check-accessibility-parent",
        title: chrome.i18n.getMessage("menu_verifyAccessibility"),
        contexts: ["all"]
    });

    // Cria o submenu para a auditoria de página inteira
    chrome.contextMenus.create({
        id: "check-accessibility-page",
        title: chrome.i18n.getMessage("menu_verifyFullPage"),
        parentId: "check-accessibility-parent",
        contexts: ["all"]
    });

    // Cria o submenu para a auditoria de elemento em foco
    chrome.contextMenus.create({
        id: "check-accessibility-element",
        title: chrome.i18n.getMessage("menu_verifyFocusedElement"),
        parentId: "check-accessibility-parent",
        contexts: ["all"]
    });

    // --- Seção para teste por região ---
    // Cria o item de menu pai para a auditoria por região
    chrome.contextMenus.create({
        id: "check-accessibility-region-parent",
        title: chrome.i18n.getMessage("menu_verifyByRegion"),
        parentId: "check-accessibility-parent",
        contexts: ["all"]
    });

    // Cria os submenus para cada região específica
    chrome.contextMenus.create({
        id: "check-accessibility-region-header",
        title: chrome.i18n.getMessage("menu_regionHeader"),
        parentId: "check-accessibility-region-parent",
        contexts: ["all"]
    });

    chrome.contextMenus.create({
        id: "check-accessibility-region-nav",
        title: chrome.i18n.getMessage("menu_regionNav"),
        parentId: "check-accessibility-region-parent",
        contexts: ["all"]
    });

    chrome.contextMenus.create({
        id: "check-accessibility-region-main",
        title: chrome.i18n.getMessage("menu_regionMain"),
        parentId: "check-accessibility-region-parent",
        contexts: ["all"]
    });

    chrome.contextMenus.create({
        id: "check-accessibility-region-footer",
        title: chrome.i18n.getMessage("menu_regionFooter"),
        parentId: "check-accessibility-region-parent",
        contexts: ["all"]
    });

    chrome.contextMenus.create({
        id: "check-accessibility-region-aside",
        title: chrome.i18n.getMessage("menu_regionAside"),
        parentId: "check-accessibility-region-parent",
        contexts: ["all"]
    });
    // --- Fim da nova seção ---

    // ===== LÓGICA DE ATUALIZAÇÃO DO CHANGELOG ATUALIZADA =====
    // Lógica para exibir a página de novidades na atualização
    if (details.reason === 'update') {
        const currentVersion = chrome.runtime.getManifest().version;
        const previousVersion = details.previousVersion;
        
        if (currentVersion !== previousVersion) {
            const lang = chrome.i18n.getUILanguage();
            // Abre o changelog em português se o idioma for 'pt', caso contrário abre em inglês
            const changelogFile = lang.startsWith('pt') ? 'changelog-pt.html' : 'changelog-en.html';
            chrome.tabs.create({ url: chrome.runtime.getURL(changelogFile) });
        }
    }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    let scope = info.menuItemId;
    if (scope.startsWith("check-accessibility-region-")) {
        scope = scope.replace("check-accessibility-region-", "");
    }

    if (info.menuItemId === "check-accessibility-page" || info.menuItemId === "check-accessibility-element" || scope) {
        try {
            await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                files: ["axe.min.js"]
            });
            await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                files: ["injected.js"]
            });
            
            let message = {};
            if (info.menuItemId === "check-accessibility-page") {
                message = { action: "run-audit-injected", scope: "page" };
            } else if (info.menuItemId === "check-accessibility-element") {
                message = { action: "run-audit-injected", scope: "element" };
            } else if (scope) {
                message = { action: "run-audit-injected", scope: scope };
            }
            
            if (Object.keys(message).length > 0) {
                chrome.tabs.sendMessage(tab.id, message);
            }
        } catch (err) {
            console.error("Erro ao injetar scripts:", err);
        }
    }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "open-vlibras-popup") {
        const textToTranslate = request.text;
        
        const popupUrl = chrome.runtime.getURL("vlibras/index.html");
        
        chrome.windows.create({
            url: popupUrl,
            type: 'popup',
            width: 320,
            height: 500
        }, (window) => {
            if (window) {
                const listener = (tabId, changeInfo, tab) => {
                    if (tabId === window.tabs[0].id && changeInfo.status === 'complete') {
                        chrome.tabs.sendMessage(tabId, { selectedText: textToTranslate });
                        chrome.tabs.onUpdated.removeListener(listener);
                    }
                };
                chrome.tabs.onUpdated.addListener(listener);
            }
        });
    }
});