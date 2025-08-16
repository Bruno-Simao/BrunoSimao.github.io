// Copyright (c) 2025 Bruno Simão de Almeida
// Esta extensão é licenciada sob a licença GPLv3.
// Consulte o arquivo LICENSE para mais detalhes.

// injected.js
if (!window.__AXE_AUDIT_INJECTED__) {
  window.__AXE_AUDIT_INJECTED__ = true;

  let currentPage = 1;
  const BUGS_PER_PAGE = 20;
  let allViolationNodes = [];
  let currentImpactFilter = 'all';
  let loadedLocaleData = null;
  let axeLocaleLoadingPromise;
  let lastInteractedElement = null;
  let lastAuditScope = 'N/A';
  let currentLang = 'pt'; // Variável para guardar o idioma
  
  const i18n = {};

  // Função para carregar todas as traduções da UI de uma vez
  function loadUiTranslations() {
    const keys = [
      "modal_title", "modal_totalFound", "modal_summaryByImpact", "modal_impactCritical", "modal_impactSerious", 
      "modal_impactModerate", "modal_impactMinor", "modal_filterByImpact", "modal_filterAll", "modal_filterCritical", 
      "modal_filterSerious", "modal_filterModerate", "modal_filterMinor", "modal_btnExportCsv", "modal_tableCaption", 
      "modal_page", "modal_pageOf", "modal_btnPrevious", "modal_btnNext", "modal_noIssuesFound", 
      "modal_noIssuesFoundForFilter", "modal_tableThBugType", "modal_tableThDescription", "modal_tableThImpact", 
      "modal_tableThWcag", "modal_tableThId", "modal_tableThAffectedElements", "modal_tableThHtml", 
      "modal_tableThErrorDetails", "modal_tableThMoreInfo", "feedback_downloadStarted", "feedback_downloadCompleted",
      "error_axeNotLoaded", "error_auditError", "error_regionNotFound", "modal_btnView", "modal_level", 
      "modal_levelNotProvided", "modal_noDescription", "modal_noImpact", "modal_noTags", "modal_noDetails",
      "modal_errorTitle", "modal_btnOk", "modal_btnClose_ariaLabel", "modal_ariaLabelMoreInfo",
      "csv_colStatus", "csv_colOwner", "csv_colTicketID", "csv_colComments", "csv_reportTitle",
      "csv_testedUrl", "csv_pageTitle", "csv_timestamp", "csv_testScope"
    ];
    keys.forEach(key => {
      i18n[key] = chrome.i18n.getMessage(key) || key;
    });
  }
  
  loadUiTranslations();

  document.addEventListener('focusin', (event) => {
      lastInteractedElement = event.target;
  }, true);

  document.addEventListener('contextmenu', (event) => {
      lastInteractedElement = event.target;
  }, true);

  (function() {
    const lang = chrome.i18n.getUILanguage();
    currentLang = lang; // Guarda o idioma detectado
    const localeFile = (lang.startsWith('pt')) ? 'pt_BR.json' : 'en.json';
    const localeUrl = chrome.runtime.getURL(`locales/${localeFile}`);

    axeLocaleLoadingPromise = fetch(localeUrl)
      .then(response => {
        if (!response.ok) {
          throw new Error(`File not found: ${localeFile}`);
        }
        return response.json();
      })
      .then(locale => {
        loadedLocaleData = locale;
      })
      .catch(err => {
        console.error('Falha ao carregar o arquivo de tradução, usando fallback para inglês.', err);
        loadedLocaleData = 'en';
      });
  })();

  function processAxeResultsLocally(results) {
      allViolationNodes = [];
      results.violations.forEach(v => {
          v.nodes.forEach(node => {
              const finalFailureSummary = node.failureSummary || i18n.modal_noDetails;
              
              const translatedHelp = loadedLocaleData && loadedLocaleData.rules && loadedLocaleData.rules[v.id] ? loadedLocaleData.rules[v.id].help : v.help;
              const translatedDescription = loadedLocaleData && loadedLocaleData.rules && loadedLocaleData.rules[v.id] ? loadedLocaleData.rules[v.id].description : v.description;

              allViolationNodes.push({
                  ruleId: v.id, help: translatedHelp, description: translatedDescription, helpUrl: v.helpUrl, tags: v.tags,
                  impact: node.impact || v.impact, target: node.target, html: node.html,
                  failureSummary: finalFailureSummary
              });
          });
      });
      currentPage = 1;
      showAccessibilityModal();
  }

  window.runAccessibilityAudit = function (context = null) {
    axeLocaleLoadingPromise.then(() => {
        if (typeof axe === 'undefined') {
            showErrorModal(i18n.error_axeNotLoaded);
            return;
        }

        axe.configure({ locale: loadedLocaleData });
        const axeContext = context ? context : 'body';
        
        axe.run(axeContext).then(results => {
            processAxeResultsLocally(results);
        }).catch(err => {
            console.error("Erro ao rodar a auditoria de acessibilidade:", err);
            showErrorModal(i18n.error_auditError);
        });
    });
  };

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "run-audit-injected") {
      let context = null;
      let contextName = null;
      let contextNameKey = '';

      if (request.scope === "page") {
          context = 'body';
          contextNameKey = "menu_verifyFullPage";
      } else if (request.scope === "element" && lastInteractedElement) {
          context = lastInteractedElement;
          contextNameKey = "menu_verifyFocusedElement";
      } else if (request.scope === "header") {
          context = document.querySelectorAll('header');
          contextNameKey = "menu_regionHeader";
      } else if (request.scope === "nav") {
          context = document.querySelectorAll('nav');
          contextNameKey = "menu_regionNav";
      } else if (request.scope === "main") {
          context = document.querySelectorAll('main');
          contextNameKey = "menu_regionMain";
      } else if (request.scope === "footer") {
          context = document.querySelectorAll('footer');
          contextNameKey = "menu_regionFooter";
      } else if (request.scope === "aside") {
          context = document.querySelectorAll('aside');
          contextNameKey = "menu_regionAside";
      }
      
      contextName = chrome.i18n.getMessage(contextNameKey);
      lastAuditScope = contextName;

      const isContextInvalid = (request.scope === "element" && !context) ||
                               (request.scope !== "page" && request.scope !== "element" && (!context || context.length === 0));

      if (isContextInvalid) {
          showErrorModal(chrome.i18n.getMessage("error_regionNotFound", contextName));
          sendResponse({ status: "audit failed" });
          return true;
      }
      
      window.runAccessibilityAudit(context);
      sendResponse({ status: "audit started" });
      return true;
    }
  });

  function showErrorModal(message) {
      const existing = document.getElementById("acessibilidade-modal");
      if (existing) existing.remove();
      const modal = document.createElement('div');
      modal.id = "acessibilidade-modal";
      modal.setAttribute("role", "alertdialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-labelledby", "modal-title");
      modal.setAttribute("tabindex", "-1");
      modal.style = `
        position: fixed; top: 50%; left: 50%;
        transform: translate(-50%, -50%);
        background: white; color: black; padding: 20px;
        z-index: 9999; border: 2px solid #dc3545;
        box-shadow: 0 0 20px rgba(0, 0, 0, 0.3);
        border-radius: 8px; width: 400px; font-family: Arial, sans-serif;
        font-size: 14px; text-align: center;
      `;
      modal.innerHTML = `
        <h2 id="modal-title" style="margin: 0; font-size: 20px; color: #dc3545;">${i18n.modal_errorTitle}</h2>
        <p style="margin: 15px 0;">${message}</p>
        <button id="fechar-modal" style="
            background: #007bff; color: white; border: none;
            padding: 8px 15px; border-radius: 4px;
            cursor: pointer; font-size: 14px;
        " aria-label="OK">${i18n.modal_btnOk}</button>
      `;
      document.body.appendChild(modal);
      modal.focus();
      document.getElementById('fechar-modal').addEventListener('click', () => modal.remove());
  }

  function showAccessibilityModal() {
    const existing = document.getElementById("acessibilidade-modal");
    if (existing) existing.remove();
    const modal = document.createElement('div');
    modal.id = "acessibilidade-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "modal-title");
    modal.setAttribute("tabindex", "-1");
    modal.style = `
      position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
      background: white; color: black; padding: 20px; z-index: 9999; 
      max-height: 90vh; overflow: hidden; border: 2px solid #007bff; 
      box-shadow: 0 0 20px rgba(0, 0, 0, 0.3); border-radius: 8px; 
      width: 95%; font-family: Arial, sans-serif; font-size: 14px; 
      display: flex; flex-direction: column; resize: both; 
      min-width: 400px; min-height: 300px;
    `;
    
    let html = `
      <div id="aria-live-feedback" class="visually-hidden" aria-live="polite" aria-atomic="true"></div>
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
          <h2 id="modal-title" style="margin: 0; font-size: 20px;">${i18n.modal_title}</h2>
          <button id="fechar-modal" style="
              background: #dc3545; color: white; border: none; padding: 5px 12px;
              border-radius: 4px; cursor: pointer; font-size: 18px;
              line-height: 1; align-self: flex-start;
          " aria-label="${i18n.modal_btnClose_ariaLabel}">x</button>
      </div>
    `;

    const totalViolationsCount = allViolationNodes.length;
    html += `<p style="margin-bottom: 10px;"><strong>${i18n.modal_totalFound} ${totalViolationsCount}</strong></p>`;

    const criticalCount = allViolationNodes.filter(node => node.impact === 'critical').length;
    const seriousCount = allViolationNodes.filter(node => node.impact === 'serious').length;
    const moderateCount = allViolationNodes.filter(node => node.impact === 'moderate').length;
    const minorCount = allViolationNodes.filter(node => node.impact === 'minor').length;

    html += `
      <h3 style="margin-top: 0; margin-bottom: 10px;">${i18n.modal_summaryByImpact}</h3>
      <p style="margin-bottom: 15px;">
        ${i18n.modal_impactCritical}: ${criticalCount}, ${i18n.modal_impactSerious}: ${seriousCount}, ${i18n.modal_impactModerate}: ${moderateCount}, ${i18n.modal_impactMinor}: ${minorCount}
      </p>
    `;

    const hasNoViolations = totalViolationsCount === 0;

    html += `
      <div style="margin-bottom:15px; display: flex; justify-content: space-between; align-items: center;">
        <div style="display: flex; align-items: center; gap: 8px; ${hasNoViolations ? 'opacity: 0.5;' : ''}">
            <label for="filter-impact" style="font-size: 14px; white-space: nowrap; ${hasNoViolations ? 'cursor: not-allowed;' : ''}">${i18n.modal_filterByImpact}</label>
            <select id="filter-impact" style="
              padding: 8px 15px; border: 1px solid #007bff; border-radius: 4px;
              font-size: 14px; margin-right: 10px;"
              ${hasNoViolations ? 'disabled aria-disabled="true"' : ''}
            >
              <option value="all" ${currentImpactFilter === 'all' ? 'selected' : ''}>${i18n.modal_filterAll}</option>
              <option value="critical" ${currentImpactFilter === 'critical' ? 'selected' : ''}>${i18n.modal_filterCritical}</option>
              <option value="serious" ${currentImpactFilter === 'serious' ? 'selected' : ''}>${i18n.modal_filterSerious}</option>
              <option value="moderate" ${currentImpactFilter === 'moderate' ? 'selected' : ''}>${i18n.modal_filterModerate}</option>
              <option value="minor" ${currentImpactFilter === 'minor' ? 'selected' : ''}>${i18n.modal_filterMinor}</option>
            </select>
        </div>
        <button id="btn-csv" style="
          padding:8px 15px; border:1px solid #007bff; background:#007bff;
          color:white; cursor:pointer; border-radius:4px; font-size:14px;
          ${hasNoViolations ? 'opacity: 0.5; cursor: not-allowed;' : ''}
        " ${hasNoViolations ? 'disabled aria-disabled="true"' : ''}>${i18n.modal_btnExportCsv}</button>
      </div>
    `;

    let filteredViolationNodes = allViolationNodes;
    if (currentImpactFilter !== 'all') {
        filteredViolationNodes = allViolationNodes.filter(node => node.impact === currentImpactFilter);
    }

    if (currentPage > Math.ceil(filteredViolationNodes.length / BUGS_PER_PAGE) && filteredViolationNodes.length > 0) {
        currentPage = Math.ceil(filteredViolationNodes.length / BUGS_PER_PAGE);
    } else if (filteredViolationNodes.length === 0) {
        currentPage = 1;
    }

    const totalPages = Math.ceil(filteredViolationNodes.length / BUGS_PER_PAGE);
    const startIndex = (currentPage - 1) * BUGS_PER_PAGE;
    const endIndex = Math.min(startIndex + BUGS_PER_PAGE, filteredViolationNodes.length);
    const violationsToDisplay = filteredViolationNodes.slice(startIndex, endIndex);
    
    if (hasNoViolations) {
      html += `<p style="text-align: center; font-size: 1.2em; color: green;">${i18n.modal_noIssuesFound}</p>`;
    } else if (filteredViolationNodes.length === 0) {
      html += `<p style="text-align: center; font-size: 1.2em; color: green;">${i18n.modal_noIssuesFoundForFilter}</p>`;
    } else {
      html += `
        <div style="flex-grow: 1; overflow-y: auto; margin-bottom: 15px;">
          <table style="width:100%; border-collapse:collapse; font-size:12px; table-layout: fixed;">
            <style>
              .visually-hidden {
                position: absolute; left: -10000px;
                top: auto; width: 1px; height: 1px;
                overflow: hidden;
              }
              table { width: 100%; border-collapse: collapse; font-size: 12px; }
              th, td { border: 1px solid #e0e0e0; padding: 8px; text-align: left; word-wrap: break-word; }
              th { background-color: #007bff; color: white; position: sticky; top: 0; z-index: 1; }
              tr:nth-child(even) { background-color: #f8f8f8; }
              tr:hover { background-color: #e0e0e0; }
              .impact-cell { display: flex; align-items: center; gap: 5px; }
              .impact-box { width: 12px; height: 12px; border-radius: 3px; display: inline-block; flex-shrink: 0; }
              .tooltip { position: relative; display: inline-block; cursor: help; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 150px; }
              .tooltip .tooltiptext { visibility: hidden; width: 400px; background-color: #333; color: #fff; text-align: left; border-radius: 6px; padding: 10px; position: absolute; z-index: 10000; bottom: 125%; left: 50%; margin-left: -200px; opacity: 0; transition: opacity 0.3s; word-wrap: break-word; white-space: normal; font-family: monospace; font-size: 12px; max-height: 300px; overflow-y: auto; }
              .tooltip:hover .tooltiptext { visibility: visible; opacity: 1; }
              .tooltip .tooltiptext::after { content: " "; position: absolute; top: 100%; left: 50%; margin-left: -5px; border-width: 5px; border-style: solid; border-color: #333 transparent transparent transparent; }
            </style>
            <caption style="text-align:left; font-weight:bold; margin-bottom:5px;">
              ${i18n.modal_tableCaption} (${i18n.modal_page} ${currentPage} ${i18n.modal_pageOf} ${totalPages})
            </caption>
            <thead>
              <tr>
                <th scope="col" style="width: 15%;">${i18n.modal_tableThBugType}</th>
                <th scope="col" style="width: 20%;">${i18n.modal_tableThDescription}</th>
                <th scope="col" style="width: 8%;">${i18n.modal_tableThImpact}</th>
                <th scope="col" style="width: 10%;">${i18n.modal_tableThWcag}</th>
                <th scope="col" style="width: 5%;">${i18n.modal_tableThId}</th>
                <th scope="col" style="width: 15%;">${i18n.modal_tableThAffectedElements}</th>
                <th scope="col" style="width: 12%;">${i18n.modal_tableThHtml}</th>
                <th scope="col" style="width: 10%;">${i18n.modal_tableThErrorDetails}</th>
                <th scope="col" style="width: 5%;">${i18n.modal_tableThMoreInfo}</th>
              </tr>
            </thead>
            <tbody>
      `;

      violationsToDisplay.forEach(nodeDetails => {
        const wcagTags = nodeDetails.tags.filter(tag => tag.toLowerCase().startsWith('wcag'));
        let nivel = i18n.modal_levelNotProvided;
        if (wcagTags.some(t => t.toLowerCase().includes('wcag2aaa'))) nivel = 'AAA';
        else if (wcagTags.some(t => t.toLowerCase().includes('wcag2aa'))) nivel = 'AA';
        else if (wcagTags.some(t => t.toLowerCase().includes('wcag2a'))) nivel = 'A';

        let corImpacto = '#999';
        if (nodeDetails.impact === 'critical') { corImpacto = '#dc3545'; }
        else if (nodeDetails.impact === 'serious') { corImpacto = '#ffc107'; }
        else if (nodeDetails.impact === 'moderate') { corImpacto = '#fd7e14'; }
        else if (nodeDetails.impact === 'minor') { corImpacto = '#28a745'; }

        const moreInfoLabel = chrome.i18n.getMessage("modal_ariaLabelMoreInfo", nodeDetails.help);
        
        let vlibrasButtonHtml = '';
        if (currentLang.startsWith('pt')) {
          vlibrasButtonHtml = `<button class="vlibras-button" data-text="${nodeDetails.help} ${nodeDetails.description}">VLibras</button>`;
        }

        html += `
            <tr>
              <td>${nodeDetails.help}</td>
              <td>${nodeDetails.description || i18n.modal_noDescription}</td>
              <td>
                  <div class="impact-cell">
                      <span class="impact-box" style="background-color:${corImpacto};"></span>
                      <span style="font-weight:bold; color:${corImpacto};">${nodeDetails.impact || i18n.modal_noImpact}</span>
                  </div>
              </td>
              <td>${wcagTags.join('<br>') || i18n.modal_noTags}<br>${i18n.modal_level}: ${nivel}</td>
              <td>${nodeDetails.ruleId}</td>
              <td><code>${nodeDetails.target.join(', ')}</code></td>
              <td>
                  <div class="tooltip">
                      ${escapeHtml(nodeDetails.html)}
                      <span class="tooltiptext">${escapeHtml(nodeDetails.html)}</span>
                  </div>
              </td>
              <td style="max-width:200px; overflow:auto;">${nodeDetails.failureSummary}</td>
              <td>
                <a href="${nodeDetails.helpUrl}" target="_blank" rel="noopener noreferrer" aria-label="${moreInfoLabel}">${i18n.modal_btnView}</a>
                ${vlibrasButtonHtml}
              </td>
            </tr>
        `;
      });

      html += `</tbody></table></div>`;

      if (totalPages > 1) {
        html += `
          <div style="display: flex; justify-content: center; align-items: center; margin-top: 15px;">
            <button id="prev-page" style="
              padding: 5px 10px; border: 1px solid #007bff; background: #007bff;
              color: white; cursor: pointer; border-radius: 4px; margin-right: 10px;
              ${currentPage === 1 ? 'opacity: 0.5; cursor: not-allowed;' : ''}
            " ${currentPage === 1 ? 'disabled' : ''}>${i18n.modal_btnPrevious}</button>
            <span style="font-size: 14px;">${i18n.modal_page} ${currentPage} ${i18n.modal_pageOf} ${totalPages}</span>
            <button id="next-page" style="
              padding: 5px 10px; border: 1px solid #007bff; background: #007bff;
              color: white; cursor: pointer; border-radius: 4px; margin-left: 10px;
              ${currentPage === totalPages ? 'opacity: 0.5; cursor: not-allowed;' : ''}
            " ${currentPage === totalPages ? 'disabled' : ''}>${i18n.modal_btnNext}</button>
        </div>
      `;
    }
  }

  modal.innerHTML = html;
  document.body.appendChild(modal);
  modal.focus();

  const filterDropdown = document.getElementById('filter-impact');
  if (filterDropdown) {
      filterDropdown.addEventListener('change', (event) => {
          currentImpactFilter = event.target.value;
          currentPage = 1;
          showAccessibilityModal();
      });
  }

  const csvButton = document.getElementById('btn-csv');
  if (csvButton) {
      csvButton.addEventListener('click', () => {
          const feedbackEl = document.getElementById('aria-live-feedback');
          if (feedbackEl) {
              feedbackEl.textContent = i18n.feedback_downloadStarted;
              
              setTimeout(() => {
                  feedbackEl.textContent = i18n.feedback_downloadCompleted;
              }, 1500);

              setTimeout(() => {
                  feedbackEl.textContent = '';
              }, 6000);
          }
          exportCsv(allViolationNodes);
      });
  }
  
  document.getElementById('fechar-modal').addEventListener('click', () => modal.remove());

  document.querySelectorAll('.vlibras-button').forEach(button => {
    button.addEventListener('click', (event) => {
        const textToTranslate = event.target.dataset.text;
        chrome.runtime.sendMessage({ action: "open-vlibras-popup", text: textToTranslate });
    });
  });

  if (document.getElementById('next-page')) {
      const prevButton = document.getElementById('prev-page');
      const nextButton = document.getElementById('next-page');

      if (prevButton) {
          prevButton.addEventListener('click', () => {
              if (currentPage > 1) {
                  currentPage--;
                  showAccessibilityModal();
              }
          });
      }
      if (nextButton) {
          nextButton.addEventListener('click', () => {
              if (currentPage < totalPages) {
                  currentPage++;
                  showAccessibilityModal();
              }
          });
      }
  }

  const focusableSelectors = 'a[href], area[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), iframe, object, embed, [tabindex]:not([tabindex="-1"]), [contenteditable]';
  const focusableElements = modal.querySelectorAll(focusableSelectors);
  const firstFocusable = focusableElements[0];
  const lastFocusable = focusableElements[focusableElements.length - 1];

  document.addEventListener('keydown', function trapHandler(e) {
    if (e.key === 'Escape') {
      modal.remove();
      document.removeEventListener('keydown', trapHandler);
    } else if (e.key === 'Tab') {
      if (focusableElements.length === 0) {
        e.preventDefault();
        return;
      }
      if (e.shiftKey) {
        if (document.activeElement === firstFocusable) {
          e.preventDefault();
          lastFocusable.focus();
        }
      } else {
        if (document.activeElement === lastFocusable) {
          e.preventDefault();
          firstFocusable.focus();
        }
      }
    }
  });
}
window.runAccessibilityAudit = runAccessibilityAudit;
window.showAccessibilityModal = showAccessibilityModal;

function escapeHtml(text) {
  const div = document.createElement('div');
  div.innerText = text;
  return div.innerHTML;
}

function exportCsv(results) {
  const url = window.location.href;
  const pageTitle = document.title;
  const timestamp = new Date().toLocaleString(currentLang.startsWith('pt') ? 'pt-BR' : 'en-US');

  let metadataCsv = `"${i18n.csv_reportTitle}";\n`;
  metadataCsv += `"${i18n.csv_testedUrl}";"${url}"\n`;
  metadataCsv += `"${i18n.csv_pageTitle}";"${pageTitle}"\n`;
  metadataCsv += `"${i18n.csv_timestamp}";"${timestamp}"\n`;
  metadataCsv += `"${i18n.csv_testScope}";"${lastAuditScope}"\n\n`;

  const headers = [
    i18n.modal_tableThBugType, i18n.modal_tableThDescription, i18n.modal_tableThImpact,
    i18n.modal_tableThWcag, i18n.modal_tableThId, i18n.modal_tableThAffectedElements,
    i18n.modal_tableThHtml, i18n.modal_tableThErrorDetails, i18n.modal_tableThMoreInfo,
    i18n.csv_colStatus, i18n.csv_colOwner, i18n.csv_colTicketID, i18n.csv_colComments
  ];
  const headerCsv = headers.join(';') + '\n';

  let dataCsv = '';
  results.forEach(nodeDetails => {
    const wcagTags = nodeDetails.tags.filter(tag => tag.toLowerCase().startsWith('wcag'));
    let nivel = i18n.modal_levelNotProvided;
    if (wcagTags.some(t => t.toLowerCase().includes('wcag2aaa'))) nivel = 'AAA';
    else if (wcagTags.some(t => t.toLowerCase().includes('wcag2aa'))) nivel = 'AA';
    else if (wcagTags.some(t => t.toLowerCase().includes('wcag2a'))) nivel = 'A';
    
    const escapedHtml = `"${nodeDetails.html.replace(/"/g, '""')}"`;
    
    dataCsv += `"${nodeDetails.help}";"${nodeDetails.description}";"${nodeDetails.impact}";"${wcagTags.join(', ')} (${i18n.modal_level}: ${nivel})";"${nodeDetails.ruleId}";"${nodeDetails.target.join(', ')}";${escapedHtml};"${(nodeDetails.failureSummary || '').replace(/"/g, '""')}";"${nodeDetails.helpUrl}";"";"";"";""\n`;
  });

  const finalCsv = metadataCsv + headerCsv + dataCsv;
  const csvWithBOM = '\uFEFF' + finalCsv;
  const blob = new Blob([csvWithBOM], { type: 'text/csv;charset=utf-8;' });
  const blobUrl = URL.createObjectURL(blob);
  
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = 'relatorio_acessibilidade.csv';
  document.body.appendChild(link);
  link.click();
  
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  }, 100);
}
}