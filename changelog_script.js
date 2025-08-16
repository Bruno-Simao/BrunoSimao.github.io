// Copyright (c) 2025 Bruno Simão de Almeida
// Esta extensão é licenciada sob a licença GPLv3.
// Consulte o arquivo LICENSE para mais detalhes.

// changelog_script.js
document.addEventListener('DOMContentLoaded', () => {
    const translateButton = document.getElementById('translate-with-vlibras');

    if (translateButton) {
        translateButton.addEventListener('click', () => {
            // Coleta todo o texto do container da página de novidades
            const container = document.querySelector('.container');
            if (container) {
                const allText = container.innerText || container.textContent;
                if (allText.length > 0) {
                    chrome.runtime.sendMessage({ action: "open-vlibras-popup", text: allText });
                }
            }
        });
    }
});