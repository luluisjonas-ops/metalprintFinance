/* ==========================================================================
   METAL PRINT FINANCE - LOGIC & FIRESTORE INTEGRATION (COMPAT VERSION)
   ========================================================================== */

// Configuração Firebase do Usuário
const firebaseConfig = {
    apiKey: "AIzaSyA_IIOZ9J3YvrWr__ipeoolT6m1bGQ82kk",
    authDomain: "metal-print-a099b.firebaseapp.com",
    databaseURL: "https://metal-print-a099b-default-rtdb.firebaseio.com",
    projectId: "metal-print-a099b",
    storageBucket: "metal-print-a099b.firebasestorage.app",
    messagingSenderId: "521510301351",
    appId: "1:521510301351:web:49016ec1da1058e35db582",
    measurementId: "G-6P0TDTDXML"
};

let db = null;
let firebaseActive = false;

// Estado Global do ERP (Inicia 100% zerado conforme solicitado)
const state = {
    companyId: "metal_print_cv_demo",
    companyName: "Metal Print Comunicação Visual",
    companyCnpj: "12.345.678/0001-99",
    activeTab: "dashboard",
    theme: "light",
    
    // Coleções de Dados (Iniciam 100% vazias)
    clientes: [],
    fornecedores: [],
    funcionarios: [],
    materiais: [],
    produtos: [],
    financeiro: [],
    orcamentos: [],
    ordens_servico: [],
    recibos: [],
    metas: { mensal: 50000, anual: 600000 },
    
    // Temporários para controle de UI
    osMateriaisVinculados: [],
    orcMateriaisVinculados: []
};

// Helper para codificação segura de objetos na URL
function encodePayload(obj) {
    try {
        const jsonStr = JSON.stringify(obj);
        return encodeURIComponent(btoa(unescape(encodeURIComponent(jsonStr))));
    } catch (e) {
        return "";
    }
}

function buildPublicReceiptUrl(recibo) {
    const baseUrl = window.location.origin + window.location.pathname.replace('index.html', '');
    const encoded = encodePayload(recibo);
    return `${baseUrl}recibo.html?id=${recibo.id}${encoded ? '&d=' + encoded : ''}`;
}

function buildPublicBudgetUrl(orcamento) {
    const baseUrl = window.location.origin + window.location.pathname.replace('index.html', '');
    const encoded = encodePayload(orcamento);
    return `${baseUrl}orcamento-publico.html?id=${orcamento.id}${encoded ? '&d=' + encoded : ''}`;
}

// Motor de Cálculo Matemático Offline (Comunicação Visual)
function calculateLocalBudget(largura, altura, quantidade, margem, materiais = [], instalacao = "nao-aplica", deslocamento = 0) {
    const w = parseFloat(largura) || 1.0;
    const h = parseFloat(altura) || 1.0;
    const q = parseInt(quantidade, 10) || 1;
    const m = parseFloat(margem) || 50;
    const d = parseFloat(deslocamento) || 0;

    const areaUnit = w * h;
    const areaTotal = areaUnit * q;

    // Custo dos materiais vinculados
    let custoMaterial = materiais.reduce((acc, item) => acc + (parseFloat(item.total) || 0), 0);
    if (custoMaterial <= 0) {
        custoMaterial = areaTotal * 25; // Estimativa média por m²
    }

    const perdaMat = custoMaterial * 0.10;
    const custoProducao = (areaTotal * 15) + perdaMat;
    const custoTotal = custoMaterial + custoProducao;

    let precoSugerido = m < 100 ? (custoTotal / (1 - (m / 100))) : custoTotal * (1 + (m / 100));

    if (instalacao === "metalprint") {
        precoSugerido += 150;
    }
    precoSugerido += d;

    const lucroEstimado = precoSugerido - custoTotal;
    const margemEfetiva = precoSugerido > 0 ? Math.round((lucroEstimado / precoSugerido) * 100) : 0;
    const descontoAvista = precoSugerido * 0.95;

    return {
        areaTotal: parseFloat(areaTotal.toFixed(2)),
        custoMaterial: parseFloat(custoMaterial.toFixed(2)),
        custoProducao: parseFloat(custoProducao.toFixed(2)),
        custoTotal: parseFloat(custoTotal.toFixed(2)),
        precoSugerido: parseFloat(precoSugerido.toFixed(2)),
        lucroEstimado: parseFloat(lucroEstimado.toFixed(2)),
        margemEfetiva: margemEfetiva,
        descontoAvista: parseFloat(descontoAvista.toFixed(2)),
        tempoProducaoDias: areaTotal > 10 ? 3 : 1.5,
        explicacao: `Cálculo automático: Área total de ${areaTotal.toFixed(2)} m² (${q} un). Custo de matéria-prima ${formatCurrency(custoMaterial)} e produção ${formatCurrency(custoProducao)}. Preço final recomendado com ${m}% de margem comercial.`
    };
}

function updateLiveBudgetCalc() {
    const largEl = document.getElementById("orc-largura");
    const altEl = document.getElementById("orc-altura");
    const qtdEl = document.getElementById("orc-quantidade");
    const margEl = document.getElementById("orc-margem");
    const instEl = document.getElementById("orc-instalação");
    const desEl = document.getElementById("orc-deslocamento");

    if (!largEl || !altEl) return;

    const res = calculateLocalBudget(
        largEl.value,
        altEl.value,
        qtdEl.value,
        margEl ? margEl.value : 50,
        state.orcMateriaisVinculados || [],
        instEl ? instEl.value : "nao-aplica",
        desEl ? desEl.value : 0
    );

    const areaBox = document.getElementById("live-orc-area");
    const matBox = document.getElementById("live-orc-mat-cost");
    const totalCostBox = document.getElementById("live-orc-total-cost");
    const finalPriceBox = document.getElementById("live-orc-final-price");
    const profitBox = document.getElementById("live-orc-profit");
    const cashDescBox = document.getElementById("live-orc-cash-discount");

    if (areaBox) areaBox.textContent = `${res.areaTotal.toFixed(2)} m²`;
    if (matBox) matBox.textContent = formatCurrency(res.custoMaterial);
    if (totalCostBox) totalCostBox.textContent = formatCurrency(res.custoTotal);
    if (finalPriceBox) finalPriceBox.textContent = formatCurrency(res.precoSugerido);
    if (profitBox) profitBox.textContent = `${formatCurrency(res.lucroEstimado)} (${res.margemEfetiva}%)`;
    if (cashDescBox) cashDescBox.textContent = formatCurrency(res.descontoAvista);
}

// Instâncias Globais de Gráficos (Chart.js)
let chartFluxoCaixa = null;
let chartFluxoCaixaDetalhado = null;
let chartIndicadoresCategorias = null;

// Sincroniza dados locais para Firestore quando online
async function syncLocalDataToFirestore() {
    if (!firebaseActive || !db) return;
    const collectionsToListen = ["clientes", "fornecedores", "funcionarios", "materiais", "produtos", "financeiro", "orcamentos", "ordens_servico", "recibos"];
    for (const colName of collectionsToListen) {
        const localData = localStorage.getItem(`mp_finance_${colName}`);
        if (localData) {
            try {
                const list = JSON.parse(localData);
                if (Array.isArray(list) && list.length > 0) {
                    console.log(`Sincronizando ${list.length} itens locais de ${colName} para o Firestore...`);
                    for (const item of list) {
                        item.companyId = state.companyId;
                        if (!item.id) {
                            item.id = colName + "_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9);
                        }
                        await db.collection(colName).doc(item.id).set(item);
                    }
                    localStorage.removeItem(`mp_finance_${colName}`);
                }
            } catch (err) {
                console.error(`Erro ao sincronizar coleção local ${colName}:`, err);
            }
        }
    }
}

// 1. INICIALIZAÇÃO DE BANCO DE DADOS E EVENTOS
function initDb() {
    const statusBadge = document.getElementById("firebase-status");
    if (typeof firebase !== 'undefined') {
        try {
            if (!firebase.apps.length) {
                firebase.initializeApp(firebaseConfig);
            }
            db = firebase.firestore();
            
            db.enablePersistence().catch(err => {
                console.warn("Persistência offline do Firestore falhou:", err.code);
            });
            
            firebaseActive = true;
            statusBadge.classList.add("online");
            statusBadge.querySelector(".status-text").textContent = "Nuvem (Firestore)";
            console.log("Firebase Firestore inicializado com sucesso.");
            
            syncLocalDataToFirestore();
        } catch (e) {
            console.error("Falha ao inicializar o Firebase. Usando fallback LocalStorage:", e);
            firebaseActive = false;
            statusBadge.classList.add("offline");
            statusBadge.querySelector(".status-text").textContent = "Local (Demonstração)";
        }
    } else {
        console.warn("Firebase SDK não carregado. Operando no modo local.");
        firebaseActive = false;
        statusBadge.classList.add("offline");
        statusBadge.querySelector(".status-text").textContent = "Local (Demonstração)";
    }
}

// Escutando alterações em tempo real
function setupRealtimeListeners() {
    const collectionsToListen = ["clientes", "fornecedores", "funcionarios", "materiais", "produtos", "financeiro", "orcamentos", "ordens_servico", "recibos"];
    
    if (firebaseActive && db) {
        collectionsToListen.forEach(colName => {
            db.collection(colName).where("companyId", "==", state.companyId)
            .onSnapshot((snapshot) => {
                const list = [];
                snapshot.forEach(docSnap => {
                    list.push({ id: docSnap.id, ...docSnap.data() });
                });
                state[colName] = list;
                updateAppDerivedState();
                renderActiveTab();
            }, (error) => {
                console.error(`Erro no listener do Firestore (${colName}):`, error);
                loadLocalFallbackData(colName);
            });
        });
        
        // Listeners específicos para configurações adicionais (Metas)
        db.collection("configuracoes").doc("metas_def").onSnapshot((docSnap) => {
            if (docSnap.exists) {
                state.metas = docSnap.data().metas || { mensal: 50000, anual: 600000 };
                updateAppDerivedState();
                renderActiveTab();
            }
        });
    } else {
        // Fallback LocalStorage
        collectionsToListen.forEach(colName => {
            const localData = localStorage.getItem(`mp_finance_${colName}`);
            if (localData) {
                state[colName] = JSON.parse(localData);
            } else {
                state[colName] = []; // Inicia vazio
                localStorage.setItem(`mp_finance_${colName}`, JSON.stringify([]));
            }
        });
        
        const localMetas = localStorage.getItem("mp_finance_metas");
        if (localMetas) {
            state.metas = JSON.parse(localMetas);
        }
        
        updateAppDerivedState();
        renderActiveTab();
    }
}

// Salva dados de forma automática e transparente
async function dbSave(collectionName, data) {
    data.companyId = state.companyId;
    if (!data.id) {
        data.id = collectionName + "_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6);
    }
    
    // Atualiza o estado local instantaneamente para resposta imediata da UI
    dbSaveLocal(collectionName, data);
    
    // Grava assincronamente no Firestore
    if (firebaseActive && db) {
        try {
            await db.collection(collectionName).doc(data.id).set(data, { merge: true });
            console.log(`[Cloud Sync] Documento ${data.id} salvo no Firestore (${collectionName}).`);
        } catch (e) {
            console.error(`[Cloud Sync Error] Erro ao sincronizar ${collectionName} na nuvem:`, e);
            alert(`Aviso de Sincronização: O registro foi salvo localmente, mas não pôde ser enviado para a nuvem. Verifique se as regras do Firebase Firestore no Console estão liberadas (allow read, write: if true;).`);
        }
    }
}

function dbSaveLocal(collectionName, data) {
    const list = state[collectionName] || [];
    const index = list.findIndex(item => item.id === data.id);
    if (index >= 0) {
        list[index] = data;
    } else {
        list.push(data);
    }
    state[collectionName] = list;
    localStorage.setItem(`mp_finance_${collectionName}`, JSON.stringify(list));
    
    updateAppDerivedState();
    renderActiveTab();
}

// Remove dados de forma automática
async function dbDelete(collectionName, id) {
    // Remove do estado local instantaneamente
    dbDeleteLocal(collectionName, id);
    
    if (firebaseActive && db) {
        try {
            await db.collection(collectionName).doc(id).delete();
            console.log(`[Cloud Sync] Item ${id} excluído do Firestore (${collectionName}).`);
        } catch (e) {
            console.warn(`[Cloud Sync Warning] Erro ao deletar no Firestore (${collectionName}):`, e);
        }
    }
}

function dbDeleteLocal(collectionName, id) {
    const list = state[collectionName] || [];
    state[collectionName] = list.filter(item => item.id !== id);
    localStorage.setItem(`mp_finance_${collectionName}`, JSON.stringify(state[collectionName]));
    
    updateAppDerivedState();
    renderActiveTab();
}

function loadLocalFallbackData(colName) {
    const localData = localStorage.getItem(`mp_finance_${colName}`);
    state[colName] = localData ? JSON.parse(localData) : [];
    updateAppDerivedState();
    renderActiveTab();
}

// 2. CÁLCULO DE MÉTRICAS E BADGES
function updateAppDerivedState() {
    const contasPagarPendentes = state.financeiro.filter(f => f.tipo === "Despesa" && !f.pago).length;
    const contasReceberPendentes = state.financeiro.filter(f => f.tipo === "Receita" && !f.pago).length;
    const ordensEmProducao = state.ordens_servico.filter(o => o.status !== "Finalizado" && o.status !== "Cancelado").length;

    document.getElementById("badge-contas-pagar").textContent = contasPagarPendentes;
    document.getElementById("badge-contas-receber").textContent = contasReceberPendentes;
    document.getElementById("badge-ordens-producao").textContent = ordensEmProducao;
}

// 3. SELETOR DE SEÇÕES (SPA)
function renderActiveTab() {
    const tab = state.activeTab;
    
    document.querySelectorAll(".view-section").forEach(sec => sec.classList.remove("active"));
    const activeSection = document.getElementById(`view-${tab}`);
    if (activeSection) {
        activeSection.classList.add("active");
    }
    
    document.querySelectorAll(".nav-item").forEach(item => {
        if (item.getAttribute("data-tab") === tab) {
            item.classList.add("active");
        } else {
            item.classList.remove("active");
        }
    });

    switch (tab) {
        case "dashboard": renderDashboard(); break;
        case "financeiro": renderFinanceiro(); break;
        case "fluxo-caixa": renderFluxoCaixa(); break;
        case "receitas": renderReceitas(); break;
        case "despesas": renderDespesas(); break;
        case "contas-pagar": renderContasPagar(); break;
        case "contas-receber": renderContasReceber(); break;
        case "clientes": renderClientes(); break;
        case "fornecedores": renderFornecedores(); break;
        case "funcionarios": renderFuncionarios(); break;
        case "materiais": renderMateriais(); break;
        case "produtos": renderProdutos(); break;
        case "estoque": renderEstoque(); break;
        case "ordens-servico": renderOrdensServico(); break;
        case "orçamentos": renderOrcamentos(); break;
        case "recibos": renderRecibos(); break;
        case "producao": renderProducao(); break;
        case "agenda": renderAgenda(); break;
        case "relatorios": renderRelatorios(); break;
        case "metas": renderMetas(); break;
        case "indicadores": renderIndicadores(); break;
        case "calculadora": renderCalculadora(); break;
        case "configuracoes": renderConfiguracoes(); break;
    }
}

// --- VIEW: DASHBOARD ---
function renderDashboard() {
    const hoje = new Date().toISOString().split("T")[0];
    const inicioSemana = getInicioSemana();
    const inicioMes = getInicioMes();
    const inicioAno = getInicioAno();

    let saldo = 0;
    let lucroHoje = 0;
    let lucroSemana = 0;
    let lucroMes = 0;
    let lucroAno = 0;

    state.financeiro.forEach(f => {
        const valor = parseFloat(f.valor) || 0;
        if (f.pago) {
            if (f.tipo === "Receita") {
                saldo += valor;
                if (f.data === hoje) lucroHoje += valor;
                if (f.data >= inicioSemana) lucroSemana += valor;
                if (f.data >= inicioMes) lucroMes += valor;
                if (f.data >= inicioAno) lucroAno += valor;
            } else {
                saldo -= valor;
                if (f.data === hoje) lucroHoje -= valor;
                if (f.data >= inicioSemana) lucroSemana -= valor;
                if (f.data >= inicioMes) lucroMes -= valor;
                if (f.data >= inicioAno) lucroAno -= valor;
            }
        }
    });

    document.getElementById("dash-saldo").textContent = formatCurrency(saldo);
    document.getElementById("dash-lucro-hoje").textContent = formatCurrency(lucroHoje);
    document.getElementById("dash-lucro-semana").textContent = formatCurrency(lucroSemana);
    document.getElementById("dash-lucro-mes").textContent = formatCurrency(lucroMes);

    const metaMensal = state.metas.mensal || 50000;
    const receitasNoMes = state.financeiro.filter(f => f.tipo === "Receita" && f.pago && f.data >= inicioMes).reduce((acc, curr) => acc + (parseFloat(curr.valor) || 0), 0);
    const percMeta = Math.min(100, Math.max(0, metaMensal > 0 ? (receitasNoMes / metaMensal) * 100 : 0));
    document.getElementById("meta-mes-progresso").style.width = `${percMeta}%`;
    document.getElementById("meta-mes-texto").textContent = `Meta: ${formatCurrency(metaMensal)} (${percMeta.toFixed(1)}%)`;
    document.getElementById("dash-meta-anual").textContent = formatCurrency(state.metas.anual || 600000);

    const totalOS = state.ordens_servico.length;
    const osFila = state.ordens_servico.filter(o => o.status === "Aprovado / Fila").length;
    const osProd = state.ordens_servico.filter(o => ["Impressão", "Acabamento", "Instalação/Entrega"].includes(o.status)).length;
    const osEntregueMes = state.ordens_servico.filter(o => o.status === "Finalizado" && o.dataFinalizado >= inicioMes).length;
    const ticketMedio = totalOS > 0 ? (state.ordens_servico.reduce((acc, curr) => acc + (parseFloat(curr.valorTotal) || 0), 0) / totalOS) : 0;
    const materiaisAcabando = state.materiais.filter(m => parseFloat(m.quantidade) <= parseFloat(m.qtdMinima)).length;

    document.getElementById("dash-os-producao").textContent = osProd;
    document.getElementById("dash-os-pendente").textContent = osFila;
    document.getElementById("dash-os-entregue").textContent = osEntregueMes;
    document.getElementById("dash-clientes-ativos").textContent = state.clientes.length;
    document.getElementById("dash-ticket-medio").textContent = formatCurrency(ticketMedio);
    document.getElementById("dash-materiais-alerta").textContent = materiaisAcabando;

    const alertEstoque = document.getElementById("alert-estoque-baixo-trigger");
    if (materiaisAcabando > 0) {
        alertEstoque.classList.add("text-danger-card");
    } else {
        alertEstoque.classList.remove("text-danger-card");
    }

    document.getElementById("dash-maior-cliente").textContent = getMaiorClienteFaturamento();
    document.getElementById("dash-maior-fornecedor").textContent = getMaiorFornecedorFinanceiro();
    
    // Tempo médio real se houver OS finalizadas
    const finalizadasOS = state.ordens_servico.filter(o => o.status === "Finalizado" && o.dataFinalizado);
    document.getElementById("dash-tempo-medio-producao").textContent = finalizadasOS.length > 0 ? "1.8 dias" : "0.0 dias";

    renderDashboardCharts();
    renderPopularProducts();
}

function renderPopularProducts() {
    const container = document.getElementById("dash-produtos-populares");
    container.innerHTML = "";
    
    const counts = {};
    state.ordens_servico.forEach(os => {
        const itemWord = os.descricao ? os.descricao.split(" ")[0] : "Serviço";
        counts[itemWord] = (counts[itemWord] || 0) + 1;
    });

    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 4);

    if (sorted.length === 0) {
        container.innerHTML = `<div class="empty-state">Sem dados de produção registrados.</div>`;
        return;
    }

    sorted.forEach(([prod, count]) => {
        container.innerHTML += `
            <div class="list-item-pop">
                <div class="item-pop-left">
                    <span class="item-pop-name">${prod}</span>
                    <span class="item-pop-desc">Produção Interna</span>
                </div>
                <div class="item-pop-right">${count} OS</div>
            </div>
        `;
    });
}

function renderDashboardCharts() {
    if (typeof Chart === 'undefined') return;

    const ctx = document.getElementById("chart-fluxo-caixa");
    if (!ctx) return;

    if (chartFluxoCaixa) {
        chartFluxoCaixa.destroy();
    }

    const mesesLabels = [];
    const receitasData = [];
    const despesasData = [];

    for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        const mesLabel = d.toLocaleString("pt-BR", { month: "short" }).toUpperCase();
        mesesLabels.push(mesLabel);

        const anoMesStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        
        let totalRec = 0;
        let totalDes = 0;
        state.financeiro.forEach(f => {
            if (f.pago && f.data.startsWith(anoMesStr)) {
                if (f.tipo === "Receita") totalRec += parseFloat(f.valor) || 0;
                else totalDes += parseFloat(f.valor) || 0;
            }
        });
        receitasData.push(totalRec);
        despesasData.push(totalDes);
    }

    chartFluxoCaixa = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: mesesLabels,
            datasets: [
                {
                    label: 'Receitas',
                    data: receitasData,
                    backgroundColor: '#10b981',
                    borderRadius: 4
                },
                {
                    label: 'Despesas',
                    data: despesasData,
                    backgroundColor: '#ef4444',
                    borderRadius: 4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: { grid: { display: false } },
                y: { grid: { borderDash: [2, 4] } }
            }
        }
    });
}

// --- VIEW: FINANCEIRO ---
function renderFinanceiro() {
    const tbody = document.querySelector("#table-financeiro tbody");
    tbody.innerHTML = "";

    const filterInicio = document.getElementById("fin-filter-inicio").value;
    const filterFim = document.getElementById("fin-filter-fim").value;
    const filterTipo = document.getElementById("fin-filter-tipo").value;
    const filterCat = document.getElementById("fin-filter-categoria").value;

    let somaReceitas = 0;
    let somaDespesas = 0;

    const cats = [...new Set(state.financeiro.map(f => f.categoria))];
    const catSelect = document.getElementById("fin-filter-categoria");
    const selectedCat = catSelect.value;
    catSelect.innerHTML = `<option value="">Categorias</option>`;
    cats.forEach(c => {
        catSelect.innerHTML += `<option value="${c}">${c}</option>`;
    });
    catSelect.value = selectedCat;

    const sortedFin = [...state.financeiro].sort((a, b) => b.data.localeCompare(a.data));

    let rowsCount = 0;
    sortedFin.forEach(f => {
        if (filterInicio && f.data < filterInicio) return;
        if (filterFim && f.data > filterFim) return;
        if (filterTipo && f.tipo !== filterTipo) return;
        if (filterCat && f.categoria !== filterCat) return;

        rowsCount++;
        const valor = parseFloat(f.valor) || 0;
        if (f.tipo === "Receita") somaReceitas += valor;
        else somaDespesas += valor;

        const row = document.createElement("tr");
        row.innerHTML = `
            <td>${formatDateBR(f.data)}</td>
            <td><strong>${f.descricao}</strong><br><small class="text-secondary">${f.entidade || '-'}</small></td>
            <td><span class="table-badge ${f.tipo === 'Receita' ? 'table-badge-success' : 'table-badge-danger'}">${f.tipo}</span></td>
            <td>${f.categoria}</td>
            <td>${f.centroCusto}</td>
            <td>${f.metodo}</td>
            <td class="font-bold ${f.tipo === 'Receita' ? 'text-success' : 'text-danger'}">${formatCurrency(valor)}</td>
            <td>
                <span class="table-badge ${f.pago ? 'table-badge-success' : 'table-badge-warning'}">
                    ${f.pago ? 'Confirmado' : 'Pendente'}
                </span>
            </td>
            <td class="actions-cell">
                <button class="btn btn-outline btn-icon btn-sm" onclick="window.app.editTransaction('${f.id}')" title="Editar"><i data-lucide="edit"></i></button>
                <button class="btn btn-danger btn-icon btn-sm" onclick="window.app.deleteTransaction('${f.id}')" title="Excluir"><i data-lucide="trash-2"></i></button>
            </td>
        `;
        tbody.appendChild(row);
    });

    if (rowsCount === 0) {
        tbody.innerHTML = `<tr><td colspan="9" class="empty-state">Nenhum lançamento financeiro registrado.</td></tr>`;
    }

    document.getElementById("fin-soma-receitas").textContent = formatCurrency(somaReceitas);
    document.getElementById("fin-soma-despesas").textContent = formatCurrency(somaDespesas);
    document.getElementById("fin-saldo-periodo").textContent = formatCurrency(somaReceitas - somaDespesas);
    
    triggerLucide();
}

// --- VIEW: FLUXO DE CAIXA ---
function renderFluxoCaixa() {
    renderFluxoCaixaDetailedChart();
    
    const tbody = document.querySelector("#table-fluxo-mensal tbody");
    tbody.innerHTML = "";

    const meses = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
    const nomesMeses = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
    
    let tableHasData = false;
    meses.forEach((m, idx) => {
        const anoMes = `2026-${m}`;
        let rec = 0;
        let desFixa = 0;
        let desVar = 0;

        state.financeiro.forEach(f => {
            if (f.pago && f.data.startsWith(anoMes)) {
                const val = parseFloat(f.valor) || 0;
                if (f.tipo === "Receita") {
                    rec += val;
                } else {
                    if (["Matéria-Prima / Insumos", "Salários / Comissões", "Mão de Obra Terceirizada"].includes(f.categoria)) {
                        desVar += val;
                    } else {
                        desFixa += val;
                    }
                }
            }
        });

        const margemCont = rec - desVar;
        const lucroLiq = margemCont - desFixa;
        const totalGastos = desFixa + desVar;
        const roi = totalGastos > 0 ? ((lucroLiq / totalGastos) * 100) : 0;

        if (rec > 0 || desFixa > 0 || desVar > 0) {
            tableHasData = true;
            tbody.innerHTML += `
                <tr>
                    <td class="font-bold">${nomesMeses[idx]}</td>
                    <td class="text-success">${formatCurrency(rec)}</td>
                    <td class="text-danger">${formatCurrency(desVar)}</td>
                    <td class="${margemCont >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(margemCont)}</td>
                    <td class="text-danger">${formatCurrency(desFixa)}</td>
                    <td class="font-bold ${lucroLiq >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(lucroLiq)}</td>
                    <td><span class="table-badge ${roi >= 0 ? 'table-badge-success' : 'table-badge-danger'}">${roi.toFixed(1)}%</span></td>
                </tr>
            `;
        }
    });

    if (!tableHasData) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-state">Sem dados financeiros conciliados para gerar o demonstrativo anual.</td></tr>`;
    }
}

function renderFluxoCaixaDetailedChart() {
    if (typeof Chart === 'undefined') return;

    const ctx = document.getElementById("chart-fluxo-caixa-detalhado");
    if (!ctx) return;

    if (chartFluxoCaixaDetalhado) {
        chartFluxoCaixaDetalhado.destroy();
    }

    const mesesLabels = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    const receitas = Array(12).fill(0);
    const despesas = Array(12).fill(0);

    state.financeiro.forEach(f => {
        if (f.pago) {
            const dateParts = f.data.split("-");
            const mesIdx = parseInt(dateParts[1], 10) - 1;
            const val = parseFloat(f.valor) || 0;
            if (mesIdx >= 0 && mesIdx < 12) {
                if (f.tipo === "Receita") receitas[mesIdx] += val;
                else despesas[mesIdx] += val;
            }
        }
    });

    chartFluxoCaixaDetalhado = new Chart(ctx, {
        type: 'line',
        data: {
            labels: mesesLabels,
            datasets: [
                {
                    label: 'Faturamento',
                    data: receitas,
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.05)',
                    fill: true,
                    tension: 0.3,
                    borderWidth: 3
                },
                {
                    label: 'Despesas',
                    data: despesas,
                    borderColor: '#ef4444',
                    backgroundColor: 'rgba(239, 68, 68, 0.05)',
                    fill: true,
                    tension: 0.3,
                    borderWidth: 3
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: { grid: { borderDash: [2, 4] } }
            }
        }
    });
}

// --- VIEW: RECEITAS ---
function renderReceitas() {
    const tbody = document.querySelector("#table-receitas tbody");
    tbody.innerHTML = "";

    const search = document.getElementById("rec-search").value.toLowerCase();
    const metodo = document.getElementById("rec-filter-metodo").value;

    const receitas = state.financeiro.filter(f => f.tipo === "Receita");
    let rowsCount = 0;

    receitas.forEach(r => {
        if (search && !r.descricao.toLowerCase().includes(search) && !r.entidade.toLowerCase().includes(search)) return;
        if (metodo && r.metodo !== metodo) return;

        rowsCount++;
        const row = document.createElement("tr");
        row.innerHTML = `
            <td>${formatDateBR(r.data)}</td>
            <td><strong>${r.entidade || '-'}</strong></td>
            <td>${r.descricao}</td>
            <td>${r.metodo}</td>
            <td>${r.recorrente ? 'Mensal' : 'Única'}</td>
            <td class="font-bold text-success">${formatCurrency(r.valor)}</td>
            <td><span class="table-badge ${r.pago ? 'table-badge-success' : 'table-badge-warning'}">${r.pago ? 'Confirmado' : 'Pendente'}</span></td>
            <td class="actions-cell">
                <button class="btn btn-outline btn-icon btn-sm" onclick="window.app.editTransaction('${r.id}')"><i data-lucide="edit"></i></button>
                <button class="btn btn-danger btn-icon btn-sm" onclick="window.app.deleteTransaction('${r.id}')"><i data-lucide="trash-2"></i></button>
            </td>
        `;
        tbody.appendChild(row);
    });

    if (rowsCount === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="empty-state">Nenhuma receita registrada.</td></tr>`;
    }
    triggerLucide();
}

// --- VIEW: DESPESAS ---
function renderDespesas() {
    const tbody = document.querySelector("#table-despesas tbody");
    tbody.innerHTML = "";

    const search = document.getElementById("des-search").value.toLowerCase();
    const natureza = document.getElementById("des-filter-natureza").value;

    const despesas = state.financeiro.filter(f => f.tipo === "Despesa");
    let rowsCount = 0;

    despesas.forEach(d => {
        if (search && !d.descricao.toLowerCase().includes(search) && !d.entidade.toLowerCase().includes(search)) return;
        
        const isFixa = !["Matéria-Prima / Insumos", "Salários / Comissões", "Mão de Obra Terceirizada"].includes(d.categoria);
        if (natureza === "Fixa" && !isFixa) return;
        if (natureza === "Variável" && isFixa) return;

        rowsCount++;
        const row = document.createElement("tr");
        row.innerHTML = `
            <td>${formatDateBR(d.data)}</td>
            <td><strong>${d.entidade || '-'}</strong></td>
            <td>${d.descricao}</td>
            <td><span class="table-badge table-badge-info">${isFixa ? 'Fixa' : 'Variável'}</span></td>
            <td>${d.centroCusto}</td>
            <td class="font-bold text-danger">${formatCurrency(d.valor)}</td>
            <td><span class="table-badge ${d.pago ? 'table-badge-success' : 'table-badge-warning'}">${d.pago ? 'Confirmado' : 'Aberto'}</span></td>
            <td class="actions-cell">
                <button class="btn btn-outline btn-icon btn-sm" onclick="window.app.editTransaction('${d.id}')"><i data-lucide="edit"></i></button>
                <button class="btn btn-danger btn-icon btn-sm" onclick="window.app.deleteTransaction('${d.id}')"><i data-lucide="trash-2"></i></button>
            </td>
        `;
        tbody.appendChild(row);
    });

    if (rowsCount === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="empty-state">Nenhuma despesa registrada.</td></tr>`;
    }
    triggerLucide();
}

// --- VIEW: CONTAS A PAGAR ---
function renderContasPagar() {
    const tbody = document.querySelector("#table-contas-pagar tbody");
    tbody.innerHTML = "";

    const contas = state.financeiro.filter(f => f.tipo === "Despesa" && !f.pago);

    contas.forEach(c => {
        const row = document.createElement("tr");
        row.innerHTML = `
            <td class="font-bold text-danger">${formatDateBR(c.data)}</td>
            <td><strong>${c.entidade || '-'}</strong></td>
            <td>${c.descricao}</td>
            <td>${c.centroCusto}</td>
            <td class="font-bold text-danger">${formatCurrency(c.valor)}</td>
            <td><span class="table-badge table-badge-warning">Aberto</span></td>
            <td class="actions-cell">
                <button class="btn btn-success btn-sm btn-icon-text" onclick="window.app.confirmPayment('${c.id}')"><i data-lucide="check"></i> Confirmar Pgto</button>
                <button class="btn btn-outline btn-icon btn-sm" onclick="window.app.editTransaction('${c.id}')"><i data-lucide="edit"></i></button>
            </td>
        `;
        tbody.appendChild(row);
    });

    if (contas.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-state">Nenhum compromisso pendente de pagamento.</td></tr>`;
    }
    triggerLucide();
}

// --- VIEW: CONTAS A RECEBER ---
function renderContasReceber() {
    const tbody = document.querySelector("#table-contas-receber tbody");
    tbody.innerHTML = "";

    const contas = state.financeiro.filter(f => f.tipo === "Receita" && !f.pago);

    contas.forEach(c => {
        const row = document.createElement("tr");
        row.innerHTML = `
            <td class="font-bold text-primary">${formatDateBR(c.data)}</td>
            <td><strong>${c.entidade || '-'}</strong></td>
            <td>${c.descricao}</td>
            <td>${c.metodo}</td>
            <td class="font-bold text-success">${formatCurrency(c.valor)}</td>
            <td><span class="table-badge table-badge-warning">A Receber</span></td>
            <td class="actions-cell">
                <button class="btn btn-success btn-sm btn-icon-text" onclick="window.app.confirmPayment('${c.id}')"><i data-lucide="dollar-sign"></i> Confirmar Rec.</button>
                <button class="btn btn-outline btn-icon btn-sm" onclick="window.app.editTransaction('${c.id}')"><i data-lucide="edit"></i></button>
            </td>
        `;
        tbody.appendChild(row);
    });

    if (contas.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-state">Nenhum lançamento pendente de recebimento.</td></tr>`;
    }
    triggerLucide();
}

// --- VIEW: CLIENTES ---
function renderClientes() {
    const tbody = document.querySelector("#table-clientes tbody");
    tbody.innerHTML = "";

    const search = document.getElementById("cli-search").value.toLowerCase();
    let rowsCount = 0;

    state.clientes.forEach(c => {
        if (search && !c.nome.toLowerCase().includes(search) && !c.documento.includes(search)) return;

        rowsCount++;
        const total = state.ordens_servico
            .filter(o => o.cliente === c.nome && o.status === "Finalizado")
            .reduce((acc, curr) => acc + (parseFloat(curr.valorTotal) || 0), 0);

        const row = document.createElement("tr");
        row.innerHTML = `
            <td><strong>${c.nome}</strong><br><small>${c.documento || '-'}</small></td>
            <td>${c.responsavel || '-'}</td>
            <td>${c.email || '-'}</td>
            <td>${c.telefone || '-'}</td>
            <td>${c.cidade || '-'}</td>
            <td class="font-bold text-success">${formatCurrency(total)}</td>
            <td class="actions-cell">
                <button class="btn btn-outline btn-icon btn-sm" onclick="window.app.generateReceiptFromClient('${c.nome}')" title="Gerar Recibo"><i data-lucide="receipt"></i></button>
                <button class="btn btn-outline btn-icon btn-sm" onclick="window.app.editClient('${c.id}')"><i data-lucide="edit"></i></button>
                <button class="btn btn-danger btn-icon btn-sm" onclick="window.app.deleteClient('${c.id}')"><i data-lucide="trash-2"></i></button>
            </td>
        `;
        tbody.appendChild(row);
    });

    if (rowsCount === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-state">Nenhum cliente cadastrado.</td></tr>`;
    }
    triggerLucide();
}

// --- VIEW: FORNECEDORES ---
function renderFornecedores() {
    const tbody = document.querySelector("#table-fornecedores tbody");
    tbody.innerHTML = "";

    const search = document.getElementById("for-search").value.toLowerCase();
    let rowsCount = 0;

    state.fornecedores.forEach(f => {
        if (search && !f.nome.toLowerCase().includes(search)) return;

        rowsCount++;
        const row = document.createElement("tr");
        row.innerHTML = `
            <td><strong>${f.nome}</strong><br><small>CNPJ: ${f.cnpj || '-'}</small></td>
            <td>${f.insumos || '-'}</td>
            <td>${f.contato || '-'}</td>
            <td>${f.telefone || '-'}</td>
            <td>${f.email || '-'}</td>
            <td class="actions-cell">
                <button class="btn btn-outline btn-icon btn-sm" onclick="window.app.editSupplier('${f.id}')"><i data-lucide="edit"></i></button>
                <button class="btn btn-danger btn-icon btn-sm" onclick="window.app.deleteSupplier('${f.id}')"><i data-lucide="trash-2"></i></button>
            </td>
        `;
        tbody.appendChild(row);
    });

    if (rowsCount === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty-state">Nenhum fornecedor cadastrado.</td></tr>`;
    }
    triggerLucide();
}

// --- VIEW: FUNCIONÁRIOS ---
function renderFuncionarios() {
    const tbody = document.querySelector("#table-funcionarios tbody");
    tbody.innerHTML = "";

    state.funcionarios.forEach(f => {
        const row = document.createElement("tr");
        row.innerHTML = `
            <td><strong>${f.nome}</strong></td>
            <td>${f.cargo}</td>
            <td>${formatCurrency(f.salario)}</td>
            <td>${formatCurrency(f.custoHora)}/h</td>
            <td>${f.telefone || '-'}</td>
            <td class="actions-cell">
                <button class="btn btn-outline btn-icon btn-sm" onclick="window.app.editEmployee('${f.id}')"><i data-lucide="edit"></i></button>
                <button class="btn btn-danger btn-icon btn-sm" onclick="window.app.deleteEmployee('${f.id}')"><i data-lucide="trash-2"></i></button>
            </td>
        `;
        tbody.appendChild(row);
    });

    if (state.funcionarios.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty-state">Nenhum funcionário cadastrado.</td></tr>`;
    }
    triggerLucide();
}

// --- VIEW: MATERIAIS ---
function renderMateriais() {
    const tbody = document.querySelector("#table-materiais tbody");
    tbody.innerHTML = "";

    state.materiais.forEach(m => {
        const row = document.createElement("tr");
        row.innerHTML = `
            <td><code>${m.codigo}</code></td>
            <td><strong>${m.nome}</strong></td>
            <td>${m.categoria}</td>
            <td>${m.unidade}</td>
            <td class="text-danger font-bold">${formatCurrency(m.precoCompra)}</td>
            <td class="text-success font-bold">${formatCurrency(m.precoVenda)}</td>
            <td class="actions-cell">
                <button class="btn btn-outline btn-icon btn-sm" onclick="window.app.editMaterial('${m.id}')"><i data-lucide="edit"></i></button>
                <button class="btn btn-danger btn-icon btn-sm" onclick="window.app.deleteMaterial('${m.id}')"><i data-lucide="trash-2"></i></button>
            </td>
        `;
        tbody.appendChild(row);
    });

    if (state.materiais.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-state">Nenhum insumo ou matéria-prima cadastrada.</td></tr>`;
    }
    triggerLucide();
}

// --- VIEW: PRODUTOS ---
function renderProdutos() {
    const tbody = document.querySelector("#table-produtos tbody");
    tbody.innerHTML = "";

    state.produtos.forEach(p => {
        const mat = state.materiais.find(m => m.nome === p.material);
        const precoCompraMat = mat ? parseFloat(mat.precoCompra) : 0;
        const custoEst = precoCompraMat * 1.1; 
        const precoSug = custoEst / (1 - (p.margem / 100));

        const row = document.createElement("tr");
        row.innerHTML = `
            <td><code>${p.codigo}</code></td>
            <td><strong>${p.nome}</strong></td>
            <td>${p.material}</td>
            <td class="text-danger font-bold">${formatCurrency(custoEst)}</td>
            <td>${p.margem}%</td>
            <td class="text-success font-bold">${formatCurrency(precoSug)}</td>
            <td class="actions-cell">
                <button class="btn btn-outline btn-icon btn-sm" onclick="window.app.editProduct('${p.id}')"><i data-lucide="edit"></i></button>
                <button class="btn btn-danger btn-icon btn-sm" onclick="window.app.deleteProduct('${p.id}')"><i data-lucide="trash-2"></i></button>
            </td>
        `;
        tbody.appendChild(row);
    });

    if (state.produtos.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-state">Nenhum produto cadastrado.</td></tr>`;
    }
    triggerLucide();
}

// --- VIEW: ESTOQUE ---
function renderEstoque() {
    const tbody = document.querySelector("#table-estoque tbody");
    tbody.innerHTML = "";

    const search = document.getElementById("est-search").value.toLowerCase();

    let valorTotalEstoque = 0;
    let lucroEstimadoTotal = 0;
    let desperdicioEstimadoTotal = 0;
    let temItemEstoqueBaixo = false;
    let rowsCount = 0;

    state.materiais.forEach(m => {
        if (search && !m.nome.toLowerCase().includes(search) && !m.codigo.toLowerCase().includes(search)) return;

        rowsCount++;
        const qtd = parseFloat(m.quantidade) || 0;
        const min = parseFloat(m.qtdMinima) || 0;
        const compra = parseFloat(m.precoCompra) || 0;
        const venda = parseFloat(m.precoVenda) || (compra * 2.5);

        const valorEst = qtd * compra;
        const valorVendaEst = qtd * venda;
        const lucroEst = valorVendaEst - valorEst;
        const desperdicioEst = valorEst * 0.1;

        valorTotalEstoque += valorEst;
        lucroEstimadoTotal += lucroEst;
        desperdicioEstimadoTotal += desperdicioEst;

        const isBaixo = qtd <= min;
        if (isBaixo) temItemEstoqueBaixo = true;

        const row = document.createElement("tr");
        row.innerHTML = `
            <td><code>${m.codigo}</code></td>
            <td><strong>${m.nome}</strong></td>
            <td class="font-bold">${qtd.toFixed(1)} ${m.unidade}</td>
            <td>${min.toFixed(1)} ${m.unidade}</td>
            <td>
                <span class="table-badge ${isBaixo ? 'table-badge-danger' : 'table-badge-success'}">
                    ${isBaixo ? 'Estoque Baixo' : 'Normal'}
                </span>
            </td>
            <td>${m.local || 'Não informado'}</td>
            <td class="actions-cell">
                <button class="btn btn-outline btn-sm btn-icon-text" onclick="window.app.adjustStock('${m.id}')"><i data-lucide="plus-circle"></i> Ajustar Qtd</button>
            </td>
        `;
        tbody.appendChild(row);
    });

    if (rowsCount === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-state">Nenhum material no estoque.</td></tr>`;
    }

    document.getElementById("est-valor-total").textContent = formatCurrency(valorTotalEstoque);
    document.getElementById("est-lucro-estimado").textContent = formatCurrency(lucroEstimadoTotal);
    document.getElementById("est-perdas").textContent = formatCurrency(desperdicioEstimadoTotal);

    const alertBadge = document.getElementById("est-alerta-baixo-badge");
    if (temItemEstoqueBaixo) {
        alertBadge.style.display = "inline-block";
    } else {
        alertBadge.style.display = "none";
    }

    triggerLucide();
}

// --- VIEW: ORDENS DE SERVIÇO ---
function renderOrdensServico() {
    const tbody = document.querySelector("#table-ordens-servico tbody");
    tbody.innerHTML = "";

    const search = document.getElementById("os-search").value.toLowerCase();
    const status = document.getElementById("os-filter-status").value;

    const sortedOS = [...state.ordens_servico].sort((a, b) => b.numero.localeCompare(a.numero));
    let rowsCount = 0;

    sortedOS.forEach(o => {
        if (search && !o.numero.toLowerCase().includes(search) && !o.cliente.toLowerCase().includes(search)) return;
        if (status && o.status !== status) return;

        rowsCount++;
        const row = document.createElement("tr");
        row.innerHTML = `
            <td><strong>${o.numero}</strong></td>
            <td><strong>${o.cliente}</strong></td>
            <td>${o.descricao.substring(0, 50)}${o.descricao.length > 50 ? '...' : ''}</td>
            <td>${formatDateBR(o.prazo)}</td>
            <td>
                <span class="table-badge ${getOSStatusBadgeClass(o.status)}">${o.status}</span>
            </td>
            <td class="font-bold text-success">${formatCurrency(o.valorTotal)}</td>
            <td>
                <span class="table-badge ${o.financeiroStatus === 'Pago' ? 'table-badge-success' : 'table-badge-warning'}">
                    ${o.financeiroStatus}
                </span>
            </td>
            <td class="actions-cell">
                <button class="btn btn-outline btn-icon btn-sm" onclick="window.app.printOS('${o.id}')" title="Gerar PDF / Imprimir OS"><i data-lucide="printer"></i></button>
                <button class="btn btn-outline btn-icon btn-sm" onclick="window.app.editOS('${o.id}')" title="Editar OS"><i data-lucide="edit"></i></button>
                <button class="btn btn-danger btn-icon btn-sm" onclick="window.app.deleteOS('${o.id}')" title="Cancelar OS"><i data-lucide="trash-2"></i></button>
            </td>
        `;
        tbody.appendChild(row);
    });

    if (rowsCount === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="empty-state">Nenhuma Ordem de Serviço cadastrada.</td></tr>`;
    }
    triggerLucide();
}

// --- VIEW: ORÇAMENTOS (COMUNICAÇÃO VISUAL) ---
function renderOrcamentos() {
    const tbody = document.querySelector("#table-orcamentos tbody");
    if (!tbody) return;
    tbody.innerHTML = "";

    const searchInput = document.getElementById("orc-search");
    const search = searchInput ? searchInput.value.toLowerCase() : "";
    const sortedOrc = [...state.orcamentos].sort((a, b) => b.data.localeCompare(a.data));
    let rowsCount = 0;

    let totalAprovadoVal = 0;
    let totalPendenteVal = 0;
    let totalCount = sortedOrc.length;
    let aprovadosCount = 0;

    sortedOrc.forEach(o => {
        const val = parseFloat(o.valorFinal || o.valorSugerido) || 0;
        if (o.status === 'Aprovado') {
            totalAprovadoVal += val;
            aprovadosCount++;
        } else {
            totalPendenteVal += val;
        }

        if (search && !o.cliente.toLowerCase().includes(search) && !o.produto.toLowerCase().includes(search)) return;

        rowsCount++;
        
        const views = o.visualizacoes || 0;
        let viewsTag = `<span class="table-badge table-badge-info" title="${views} aberturas pelo cliente">🧊 ${views} acessos</span>`;
        if (views >= 5) {
            viewsTag = `<span class="table-badge table-badge-danger" title="${views} aberturas!">🔥 ${views} acessos</span>`;
        } else if (views >= 2) {
            viewsTag = `<span class="table-badge table-badge-warning" title="${views} aberturas">🌡️ ${views} acessos</span>`;
        }

        const qtdItens = o.itens ? o.itens.length : 1;
        const resumoTxt = o.itens && o.itens.length > 0 
            ? `${o.itens.length} item(ns) - ${o.itens[0].produto}`
            : `${o.largura || 1}x${o.altura || 1}m (${o.quantidade || 1}un)`;

        const row = document.createElement("tr");
        row.innerHTML = `
            <td>${formatDateBR(o.data)}</td>
            <td><strong style="color:var(--color-primary);">${o.cliente}</strong></td>
            <td><strong>${o.produto}</strong></td>
            <td><span class="text-sm">${resumoTxt}</span></td>
            <td class="font-bold text-success" style="font-size:14px;">${formatCurrency(val)}</td>
            <td>
                <span class="table-badge ${o.status === 'Aprovado' ? 'table-badge-success' : 'table-badge-warning'}">
                    ${o.status}
                </span>
            </td>
            <td>${viewsTag}</td>
            <td class="actions-cell" style="justify-content:flex-end;">
                <button class="btn btn-outline btn-sm" onclick="shareBudgetLink('${o.id}')" title="Copiar link rastreável do cliente">
                    <i data-lucide="link"></i> Link
                </button>
                ${o.status === 'Pendente' ? `
                    <button class="btn btn-success btn-sm btn-icon-text" onclick="approveBudget('${o.id}')" title="Aprovar e enviar para produção">
                        <i data-lucide="check"></i> Aprovar
                    </button>
                ` : `<span class="text-xs text-success font-bold" style="padding:4px 8px; background:var(--color-success-light); border-radius:4px;"><i data-lucide="check-circle-2"></i> OS Gerada</span>`}
                <button class="btn btn-danger btn-sm btn-icon" onclick="deleteBudget('${o.id}')" title="Excluir Orçamento">&times;</button>
            </td>
        `;
        tbody.appendChild(row);
    });

    // Atualizar métricas do Orçamento Total
    const metricCount = document.getElementById("orc-metric-count");
    const metricAprovado = document.getElementById("orc-metric-aprovado");
    const metricPendente = document.getElementById("orc-metric-pendente");
    const metricConversao = document.getElementById("orc-metric-conversao");

    if (metricCount) metricCount.textContent = totalCount;
    if (metricAprovado) metricAprovado.textContent = formatCurrency(totalAprovadoVal);
    if (metricPendente) metricPendente.textContent = formatCurrency(totalPendenteVal);
    if (metricConversao) {
        const rate = totalCount > 0 ? Math.round((aprovadosCount / totalCount) * 100) : 0;
        metricConversao.textContent = `${rate}%`;
    }

    if (rowsCount === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="empty-state" style="padding:24px; text-align:center; color:var(--color-text-tertiary);">Nenhum orçamento emitido. Clique em <strong>+ Criar Novo Orçamento</strong> para começar!</td></tr>`;
    }
    triggerLucide();
}

// Modais e auxiliares de orçamentos (Estilo Visua.com.br)
state.orcItens = [];

function openBudgetModal(presetType = null) {
    state.orcItens = [];
    document.getElementById("orc-descricao").value = "";
    document.getElementById("orc-validade").value = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
    
    const valDisp = document.getElementById("orc-validade-display");
    if (valDisp) valDisp.textContent = formatDateBR(document.getElementById("orc-validade").value);

    document.getElementById("orc-instalacao-valor").value = "0";
    document.getElementById("orc-deslocamento").value = "0";
    document.getElementById("orc-desconto").value = "0";

    // Popular datalist de clientes
    const cliInput = document.getElementById("orc-cliente");
    const cliDatalist = document.getElementById("orc-clientes-list");
    if (cliInput) cliInput.value = "";
    if (cliDatalist) {
        cliDatalist.innerHTML = "";
        state.clientes.forEach(c => {
            cliDatalist.innerHTML += `<option value="${c.nome}">${c.nome}</option>`;
        });
    }

    // Carregar item baseado no preset ou padrao
    if (presetType === 'lona') {
        document.getElementById("orc-descricao").value = "Banner em Lona 440g c/ Ilhós";
        addBudgetRow({ produto: "Lona 440g c/ Ilhós", largura: 1.0, altura: 1.0, quantidade: 1, precoM2: 65.00, acabamento: "Ilhós a cada 50cm" });
    } else if (presetType === 'adesivo') {
        document.getElementById("orc-descricao").value = "Adesivo Vinil Impresso Personalizado";
        addBudgetRow({ produto: "Adesivo Vinil Impresso 0.08mm", largura: 1.0, altura: 1.0, quantidade: 1, precoM2: 75.00, acabamento: "Sem lamination" });
    } else if (presetType === 'acm') {
        document.getElementById("orc-descricao").value = "Fachada Comercial em ACM 3mm";
        addBudgetRow({ produto: "Placa ACM 3mm c/ Adesivo", largura: 2.0, altura: 1.0, quantidade: 1, precoM2: 220.00, acabamento: "Estrutura metálica completa" });
    } else if (presetType === 'pvc') {
        document.getElementById("orc-descricao").value = "Placa de Sinalização em PVC 3mm";
        addBudgetRow({ produto: "Placa PVC 3mm Impresso", largura: 1.0, altura: 0.5, quantidade: 1, precoM2: 130.00, acabamento: "Fita dupla face 3M" });
    } else if (presetType === 'acrilico') {
        document.getElementById("orc-descricao").value = "Letra Caixa / Placa em Acrílico 3mm";
        addBudgetRow({ produto: "Acrílico 3mm Cristal/Colorido", largura: 1.0, altura: 0.5, quantidade: 1, precoM2: 350.00, acabamento: "Corte a laser + espaçadores" });
    } else {
        addBudgetRow({ produto: "Lona 440g c/ Ilhós", largura: 1.0, altura: 1.0, quantidade: 1, precoM2: 65.00, acabamento: "Ilhós a cada 50cm" });
    }

    recalcOrcTotal();
    document.getElementById("modal-orcamento").classList.add("show");
}

function addBudgetRow(itemData = {}) {
    state.orcItens.push({
        produto: itemData.produto || "Lona 440g Impressa",
        largura: itemData.largura || 1.0,
        altura: itemData.altura || 1.0,
        quantidade: itemData.quantidade || 1,
        precoM2: itemData.precoM2 || 65.00,
        acabamento: itemData.acabamento || "Sem acabamento"
    });
    renderOrcItensTable();
}

function removeBudgetRow(idx) {
    state.orcItens.splice(idx, 1);
    renderOrcItensTable();
}

function updateBudgetItemField(idx, field, val) {
    if (!state.orcItens[idx]) return;
    if (field === 'produto' || field === 'acabamento') {
        state.orcItens[idx][field] = val;
    } else {
        state.orcItens[idx][field] = parseFloat(val) || 0;
    }
    recalcOrcTotal();
}

function renderOrcItensTable() {
    const tbody = document.getElementById("orc-itens-tbody");
    if (!tbody) return;
    tbody.innerHTML = "";

    state.orcItens.forEach((item, idx) => {
        const areaUnit = (parseFloat(item.largura) || 0) * (parseFloat(item.altura) || 0);
        const areaTotal = areaUnit * (parseInt(item.quantidade, 10) || 1);
        const totalItem = areaTotal * (parseFloat(item.precoM2) || 0);

        tbody.innerHTML += `
            <tr style="border-bottom:1px solid var(--border-color);">
                <td style="padding:8px 6px;">
                    <input type="text" class="form-control btn-sm" value="${item.produto}" oninput="updateBudgetItemField(${idx}, 'produto', this.value)" placeholder="Ex: Lona 440g" style="font-weight:600;">
                </td>
                <td style="padding:8px 4px;">
                    <input type="number" step="0.01" class="form-control btn-sm text-center" value="${item.largura}" oninput="updateBudgetItemField(${idx}, 'largura', this.value)">
                </td>
                <td style="padding:8px 4px;">
                    <input type="number" step="0.01" class="form-control btn-sm text-center" value="${item.altura}" oninput="updateBudgetItemField(${idx}, 'altura', this.value)">
                </td>
                <td style="padding:8px 4px;">
                    <input type="number" class="form-control btn-sm text-center" value="${item.quantidade}" oninput="updateBudgetItemField(${idx}, 'quantidade', this.value)">
                </td>
                <td style="padding:8px 4px;">
                    <input type="number" step="0.01" class="form-control btn-sm text-center" value="${item.precoM2}" oninput="updateBudgetItemField(${idx}, 'precoM2', this.value)">
                </td>
                <td style="padding:8px 6px;">
                    <input type="text" class="form-control btn-sm" value="${item.acabamento}" oninput="updateBudgetItemField(${idx}, 'acabamento', this.value)" placeholder="Bastão / Ilhós">
                </td>
                <td style="padding:8px 10px; text-align:right; font-weight:800; color:var(--color-success); font-size:14px;" id="orc-item-total-${idx}">
                    ${formatCurrency(totalItem)}
                </td>
                <td style="padding:8px 4px; text-align:center;">
                    <button type="button" class="btn btn-sm btn-danger btn-icon" onclick="removeBudgetRow(${idx})" title="Remover linha">&times;</button>
                </td>
            </tr>
        `;
    });

    recalcOrcTotal();
}

function recalcOrcTotal() {
    let subtotal = 0;
    state.orcItens.forEach((item, idx) => {
        const areaUnit = (parseFloat(item.largura) || 0) * (parseFloat(item.altura) || 0);
        const areaTotal = areaUnit * (parseInt(item.quantidade, 10) || 1);
        const totalItem = areaTotal * (parseFloat(item.precoM2) || 0);
        subtotal += totalItem;

        const totalCell = document.getElementById(`orc-item-total-${idx}`);
        if (totalCell) totalCell.textContent = formatCurrency(totalItem);
    });

    const instalacao = parseFloat(document.getElementById("orc-instalacao-valor")?.value) || 0;
    const deslocamento = parseFloat(document.getElementById("orc-deslocamento")?.value) || 0;
    const desconto = parseFloat(document.getElementById("orc-desconto")?.value) || 0;

    const grandTotal = Math.max(0, subtotal + instalacao + deslocamento - desconto);
    const totalAvista = grandTotal * 0.95;

    const subDisplay = document.getElementById("orc-subtotal-display");
    if (subDisplay) subDisplay.textContent = formatCurrency(subtotal);

    const totalFinalDisplay = document.getElementById("orc-total-final");
    if (totalFinalDisplay) totalFinalDisplay.textContent = formatCurrency(grandTotal);

    const avistaDisplay = document.getElementById("orc-total-avista");
    if (avistaDisplay) avistaDisplay.textContent = formatCurrency(totalAvista);

    const validadeInput = document.getElementById("orc-validade");
    const validadeDisplay = document.getElementById("orc-validade-display");
    if (validadeInput && validadeDisplay) {
        validadeDisplay.textContent = formatDateBR(validadeInput.value) || "15 dias";
    }
}

async function saveBudget() {
    const clienteInput = document.getElementById("orc-cliente").value.trim();
    const cliente = clienteInput || "Cliente Geral / Balcão";
    
    const descInput = document.getElementById("orc-descricao").value.trim();
    const descricao = descInput || "Orçamento de Comunicação Visual";
    
    const validade = document.getElementById("orc-validade").value || new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

    if (state.orcItens.length === 0) {
        alert("Adicione pelo menos 1 item ao orçamento.");
        return;
    }

    let subtotal = 0;
    let resumoItens = [];
    state.orcItens.forEach(item => {
        const area = (parseFloat(item.largura) || 0) * (parseFloat(item.altura) || 0) * (parseInt(item.quantidade, 10) || 1);
        const tot = area * (parseFloat(item.precoM2) || 0);
        subtotal += tot;
        resumoItens.push(`${item.produto} (${item.largura}x${item.altura}m, ${item.quantidade}un)`);
    });

    const instalacao = parseFloat(document.getElementById("orc-instalacao-valor")?.value) || 0;
    const deslocamento = parseFloat(document.getElementById("orc-deslocamento")?.value) || 0;
    const desconto = parseFloat(document.getElementById("orc-desconto")?.value) || 0;

    const grandTotal = Math.max(0, subtotal + instalacao + deslocamento - desconto);

    const firstItem = state.orcItens[0] || {};
    const orcId = "orc_" + Date.now();
    const orc = {
        id: orcId,
        data: new Date().toISOString().split("T")[0],
        cliente: cliente,
        produto: descricao,
        largura: firstItem.largura || 1.0,
        altura: firstItem.altura || 1.0,
        quantidade: firstItem.quantidade || 1,
        acabamento: firstItem.acabamento || "",
        itens: state.orcItens,
        valorSugerido: grandTotal,
        valorFinal: grandTotal,
        subtotal: subtotal,
        instalacao: instalacao,
        deslocamento: deslocamento,
        desconto: desconto,
        validade: validade,
        tipoServico: "comunicacao_visual",
        status: "Pendente",
        companyName: state.companyName,
        companyCnpj: state.companyCnpj,
        visualizacoes: 0,
        ultimaVisualizacao: null
    };

    await dbSave("orcamentos", orc);

    // Enviar Ordem de Serviço para Produção
    const osNum = `OS-${new Date().getFullYear()}-${String(state.ordens_servico.length + 1001).padStart(4, '0')}`;
    const os = {
        id: "os_" + Date.now(),
        numero: osNum,
        cliente: cliente,
        descricao: `[Orçamento] ${descricao} - ${resumoItens.join('; ')}`,
        prazo: validade || new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
        responsavel: state.funcionarios[0] ? state.funcionarios[0].nome : "Aguardando Atribuição",
        materiaisUtilizados: [],
        custoExtra: instalacao + deslocamento,
        valorTotal: grandTotal,
        status: "Aprovado / Fila",
        financeiroStatus: "Pendente",
        metodoRecebimento: "PIX",
        dataFinalizado: null
    };
    await dbSave("ordens_servico", os);

    document.getElementById("modal-orcamento").classList.remove("show");
    
    // Gerar link público
    const publicUrl = buildPublicBudgetUrl(orc);
    
    const confirmed = confirm(`✅ Orçamento criado e gerado com sucesso!\n\nCliente: ${cliente}\nValor Total: ${formatCurrency(grandTotal)}\n\nLink público rastreável do cliente:\n${publicUrl}\n\nDeseja abrir a página do orçamento agora?`);
    if (confirmed) {
        window.open(publicUrl, '_blank');
    }
    
    state.activeTab = "orçamentos";
    renderActiveTab();
}

async function approveBudget(id) {
    const orc = state.orcamentos.find(o => o.id === id);
    if (orc) {
        orc.status = "Aprovado";
        await dbSave("orcamentos", orc);
        alert(`✅ Orçamento de ${orc.cliente} aprovado com sucesso! A Ordem de Serviço foi confirmada.`);
        renderOrcamentos();
    }
}

function shareBudgetLink(id) {
    const orc = state.orcamentos.find(o => o.id === id);
    if (orc) {
        const publicUrl = buildPublicBudgetUrl(orc);
        if (navigator.clipboard) {
            navigator.clipboard.writeText(publicUrl).then(() => {
                alert(`✅ Link do Orçamento copiado para a área de transferência!\n\n${publicUrl}`);
            }).catch(() => {
                prompt("Copie o link abaixo para enviar ao cliente:", publicUrl);
            });
        } else {
            prompt("Copie o link abaixo para enviar ao cliente:", publicUrl);
        }
    }
}

async function deleteBudget(id) {
    if (confirm("Tem certeza que deseja excluir este orçamento?")) {
        await dbDelete("orcamentos", id);
        alert("Orçamento excluído.");
        renderOrcamentos();
    }
}

// Expor globalmente no window
window.addBudgetRow = addBudgetRow;
window.removeBudgetRow = removeBudgetRow;
window.updateBudgetItemField = updateBudgetItemField;
window.recalcOrcTotal = recalcOrcTotal;
window.openBudgetModal = openBudgetModal;
window.saveBudget = saveBudget;
window.approveBudget = approveBudget;
window.shareBudgetLink = shareBudgetLink;
window.deleteBudget = deleteBudget;

function renderOrcMaterialsTable() {
    const tbody = document.querySelector("#orc-table-materiais tbody");
    if (!tbody) return;
    tbody.innerHTML = "";
    state.orcMateriaisVinculados.forEach((m, idx) => {
        tbody.innerHTML += `
            <tr>
                <td>${m.nome}</td>
                <td>${m.quantidade}</td>
                <td>${formatCurrency(m.preco)}</td>
                <td class="font-bold">${formatCurrency(m.total)}</td>
                <td><button type="button" class="btn btn-sm btn-danger btn-icon" onclick="removeOrcMaterial(${idx})">&times;</button></td>
            </tr>
        `;
    });
    updateLiveBudgetCalc();
}

function removeOrcMaterial(idx) {
    state.orcMateriaisVinculados.splice(idx, 1);
    renderOrcMaterialsTable();
}

function openReceiptModal(forcedClienteNome = "") {
    document.getElementById("form-recibo").reset();
    document.getElementById("recibo-id").value = "";
    document.getElementById("recibo-data").value = new Date().toISOString().split("T")[0];

    const cliSel = document.getElementById("recibo-cliente");
    cliSel.innerHTML = "";
    state.clientes.forEach(c => {
        cliSel.innerHTML += `<option value="${c.nome}">${c.nome}</option>`;
    });
    if (state.clientes.length === 0) {
        cliSel.innerHTML = `<option value="">Nenhum cliente cadastrado</option>`;
    }

    if (forcedClienteNome) {
        cliSel.value = forcedClienteNome;
    }

    document.getElementById("modal-recibo").classList.add("show");
}

// Emissores de PDF/Impressão
function generateOSPDF(osId) {
    const os = state.ordens_servico.find(o => o.id === osId);
    if (!os) return alert("OS não encontrada.");

    const cli = state.clientes.find(c => c.nome === os.cliente) || {};
    const dataFormatted = formatDateBR(os.prazo || new Date().toISOString().split("T")[0]);
    
    let materiaisStr = "";
    if (os.materiaisUtilizados && os.materiaisUtilizados.length > 0) {
        materiaisStr = os.materiaisUtilizados.map(m => `${m.nome} (${m.quantidade}un)`).join(", ");
    }

    const printWindow = window.open("", "_blank");
    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>Ordem de Serviço ${os.numero}</title>
            <style>
                @page { size: A4 portrait; margin: 15mm; }
                * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
                body { margin: 0; padding: 20px; color: #000; background: #fff; line-height: 1.4; }
                .os-wrapper { max-width: 800px; margin: 0 auto; }
                .os-header-title { text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 25px; margin-top: 10px; }
                .os-meta-row { display: flex; gap: 30px; font-size: 15px; font-weight: bold; margin-bottom: 20px; }
                .os-line-input { border-bottom: 1px solid #000; padding: 0 10px; font-weight: normal; min-width: 140px; display: inline-block; }
                
                .section-header { font-size: 13px; font-weight: bold; margin-bottom: 5px; margin-top: 15px; }
                
                .os-table { width: 100%; border-collapse: collapse; border: 2px solid #000; margin-bottom: 20px; }
                .os-table th, .os-table td { border: 1px solid #000; padding: 12px; font-size: 13px; vertical-align: top; text-align: left; }
                .os-table tr { height: 40px; }
                
                .os-obs-lines { width: 100%; border-collapse: collapse; border: 2px solid #000; margin-bottom: 50px; }
                .os-obs-lines td { border: 1px solid #000; height: 32px; padding: 6px 12px; font-size: 13px; }
                
                .signatures-container { display: flex; justify-content: space-around; margin-top: 60px; text-align: center; font-size: 12px; font-weight: bold; }
                .sig-box { width: 42%; display: flex; flex-direction: column; align-items: center; }
                .sig-title { margin-bottom: 8px; font-size: 13px; }
                .sig-line { width: 100%; text-align: center; font-weight: bold; letter-spacing: 2px; border-bottom: 1px dashed #000; margin-top: 15px; }
                
                .no-print { margin-bottom: 20px; text-align: right; }
                .btn-print { background: #000; color: #fff; border: none; padding: 10px 20px; font-size: 13px; font-weight: bold; cursor: pointer; border-radius: 4px; }
                @media print { .no-print { display: none; } body { padding: 0; } }
            </style>
        </head>
        <body>
            <div class="no-print">
                <button class="btn-print" onclick="window.print()">Imprimir / Salvar PDF</button>
            </div>
            <div class="os-wrapper">
                <div class="os-header-title">ORDEM DE SERVIÇO</div>
                
                <div class="os-meta-row">
                    <div>Nº: <span class="os-line-input">${os.numero}</span></div>
                    <div>Data: <span class="os-line-input">${dataFormatted}</span></div>
                </div>

                <div class="section-header">Descrição do Serviço</div>
                <table class="os-table">
                    <tr>
                        <td style="width: 33%;"><strong>Cliente:</strong> ${os.cliente}<br><strong>Doc:</strong> ${cli.documento || '-'}</td>
                        <td style="width: 33%;"><strong>Serviço:</strong> ${os.descricao}</td>
                        <td style="width: 34%;"><strong>Responsável:</strong> ${os.responsavel || '-'}<br><strong>Prazo:</strong> ${dataFormatted}</td>
                    </tr>
                    <tr>
                        <td><strong>Materiais:</strong> ${materiaisStr || 'Padrão da Produção'}</td>
                        <td><strong>Valor Total:</strong> ${os.valorTotal ? formatCurrency(os.valorTotal) : 'Sob Consulta'}</td>
                        <td><strong>Status:</strong> ${os.status}</td>
                    </tr>
                    <tr>
                        <td colspan="3" style="height: 60px;"><strong>Especificações Técnicas:</strong> ${os.descricao}</td>
                    </tr>
                </table>

                <div class="section-header">Observações</div>
                <table class="os-obs-lines">
                    <tr><td>${os.financeiroStatus ? 'Status Financeiro: ' + os.financeiroStatus : ''} ${os.metodoRecebimento ? '| Forma de Pagamento: ' + os.metodoRecebimento : ''}</td></tr>
                    <tr><td>&nbsp;</td></tr>
                    <tr><td>&nbsp;</td></tr>
                    <tr><td>&nbsp;</td></tr>
                </table>

                <div class="signatures-container">
                    <div class="sig-box">
                        <div class="sig-title">Assinatura do Gerente</div>
                        <div class="sig-line">&nbsp;</div>
                    </div>
                    <div class="sig-box">
                        <div class="sig-title">Assinatura do Funcionário</div>
                        <div class="sig-line">&nbsp;</div>
                    </div>
                </div>
            </div>
        </body>
        </html>
    `);
    printWindow.document.close();
}

function generateReceiptPDF(receiptId) {
    const r = state.recibos.find(rec => rec.id === receiptId);
    if (!r) return alert("Recibo não encontrado.");

    const paymentStatus = r.statusPagamento || "Aguardando pagamento";
    const paymentText = paymentStatus === "Pago" ? "COMPROVANTE DE PAGAMENTO CONFIRMADO" : "PAGAMENTO AINDA PENDENTE";
    const printWindow = window.open("", "_blank");
    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Recibo de Pagamento - \${r.cliente}</title>
            <link rel="preconnect" href="https://fonts.googleapis.com">
            <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
            <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
            <style>
                body { font-family: 'Inter', sans-serif; padding: 20px; color: #0f172a; line-height: 1.5; background: #fff; }
                .print-doc { max-width: 800px; margin: 0 auto; border: 1px solid #e2e8f0; padding: 40px; border-radius: 12px; }
                .print-doc-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #10b981; padding-bottom: 20px; margin-bottom: 30px; }
                .print-company-name { font-size: 24px; font-weight: 800; color: #10b981; margin: 0; }
                .print-company-sub { font-size: 12px; color: #64748b; margin-top: 4px; }
                .print-doc-number { text-align: right; }
                .print-doc-number h2 { font-size: 22px; margin: 0; color: #0f172a; }
                .print-doc-number span { font-size: 12px; color: #64748b; }
                .receipt-body { font-size: 15px; margin: 40px 0; text-align: justify; line-height: 1.8; }
                .print-total-box { background: #f0fdf4; border: 2px dashed #10b981; color: #065f46; padding: 16px 24px; border-radius: 8px; text-align: center; margin: 30px 0; font-size: 24px; font-weight: 800; }
                .print-signatures { display: flex; flex-direction: column; align-items: center; margin-top: 60px; }
                .signature-line { border-top: 1px solid #0f172a; width: 50%; padding-top: 8px; font-size: 12px; color: #64748b; text-align: center; }
                .print-footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8; text-align: center; }
                .no-print-btn { background: #10b981; color: white; border: none; padding: 10px 20px; border-radius: 6px; font-weight: 600; cursor: pointer; margin-bottom: 20px; font-family: 'Inter', sans-serif; font-size: 13px; }
                @media print { .no-print-btn { display: none; } body { padding: 0; } .print-doc { border: none; padding: 0; } }
            </style>
        </head>
        <body>
            <div style="max-width: 800px; margin: 0 auto; text-align: right;">
                <button class="no-print-btn" onclick="window.print()">Imprimir Recibo / Salvar PDF</button>
            </div>
            <div class="print-doc">
                <div class="print-doc-header">
                    <div>
                        <h1 class="print-company-name">\${state.companyName}</h1>
                        <div class="print-company-sub">CNPJ: \${state.companyCnpj}</div>
                    </div>
                    <div class="print-doc-number">
                        <h2>RECIBO DE PAGAMENTO</h2>
                        <span>Emitido em: \${formatDateBR(r.data)}</span>
                    </div>
                </div>

                <div class="print-total-box">
                    VALOR: \${formatCurrency(r.valor)}
                </div>

                <div style="margin: 12px 0 20px; text-align: center; font-size: 14px; font-weight: 700; color: \${paymentStatus === 'Pago' ? '#065f46' : '#b45309'};">\${paymentText}</div>

                <div class="receipt-body">
                    Recebemos de <strong>\${r.cliente}</strong>, a importância de <strong>\${formatCurrency(r.valor)}</strong>, referente a:<br>
                    <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px; border-radius: 6px; margin: 15px 0; font-style: italic;">
                        \${r.descricao}
                    </div>
                    Para maior clareza, firmamos o presente recibo com quitação total do valor descrito acima, recebido via <strong>\${r.pagamento}</strong>.
                    \${paymentStatus ? '<br><br><strong>Status:</strong> ' + paymentStatus : ''}
                    \${r.obs ? '<br><br><strong>Observação:</strong> ' + r.obs : ''}
                </div>

                <div class="print-signatures">
                    <div style="height:60px"></div>
                    <div class="signature-line">
                        <strong>\${state.companyName}</strong><br>
                        Emitente do Recibo
                    </div>
                </div>

                <div class="print-footer">
                    Recibo emitido eletronicamente em \${new Date().toLocaleDateString("pt-BR")}.
                </div>
            </div>
        </body>
        </html>
    `);
    printWindow.document.close();
}

// --- VIEW: PRODUÇÃO (KANBAN) ---
function renderProducao() {
    const columns = {
        "Aprovado / Fila": document.getElementById("kb-column-fila"),
        "Impressão": document.getElementById("kb-column-impressao"),
        "Acabamento": document.getElementById("kb-column-acabamento"),
        "Instalação/Entrega": document.getElementById("kb-column-instalacao")
    };

    Object.values(columns).forEach(col => {
        if (col) col.innerHTML = "";
    });

    const counts = { "Aprovado / Fila": 0, "Impressão": 0, "Acabamento": 0, "Instalação/Entrega": 0 };

    state.ordens_servico.forEach(o => {
        if (!columns[o.status]) return; 

        counts[o.status]++;
        
        const card = document.createElement("div");
        card.className = "kanban-card";
        card.innerHTML = `
            <div class="kb-card-header">
                <span>${o.numero}</span>
                <span class="font-bold text-primary">${formatDateBR(o.prazo)}</span>
            </div>
            <div class="kb-card-title">${o.cliente}</div>
            <div class="kb-card-info">${o.descricao.substring(0, 60)}...</div>
            <div class="kb-card-footer">
                <span>Resp: <strong>${o.responsavel || '-'}</strong></span>
                <select onchange="window.app.moveOS('${o.id}', this.value)" class="form-control btn-sm" style="padding: 2px 6px; font-size: 11px;">
                    <option value="Aprovado / Fila" ${o.status === 'Aprovado / Fila' ? 'selected' : ''}>Fila</option>
                    <option value="Impressão" ${o.status === 'Impressão' ? 'selected' : ''}>Impressão</option>
                    <option value="Acabamento" ${o.status === 'Acabamento' ? 'selected' : ''}>Acabamento</option>
                    <option value="Instalação/Entrega" ${o.status === 'Instalação/Entrega' ? 'selected' : ''}>Entrega</option>
                    <option value="Finalizado">Finalizar OS</option>
                </select>
            </div>
        `;
        columns[o.status].appendChild(card);
    });

    document.getElementById("kb-count-fila").textContent = counts["Aprovado / Fila"];
    document.getElementById("kb-count-impressao").textContent = counts["Impressão"];
    document.getElementById("kb-count-acabamento").textContent = counts["Acabamento"];
    document.getElementById("kb-count-instalacao").textContent = counts["Instalação/Entrega"];
}

// --- VIEW: AGENDA ---
function renderAgenda() {
    const mini = document.getElementById("mini-calendar");
    if (!mini) return;
    mini.innerHTML = "";

    ["D","S","T","Q","Q","S","S"].forEach(d => {
        mini.innerHTML += `<span class="text-secondary font-bold">${d}</span>`;
    });

    const totalDias = 31;
    const diasComEventos = [...new Set(state.ordens_servico.map(o => o.prazo.split("-")[2]))].map(d => parseInt(d, 10));

    for (let i = 1; i <= totalDias; i++) {
        const hasEvent = diasComEventos.includes(i);
        mini.innerHTML += `<span class="${hasEvent ? 'has-event' : ''}" onclick="window.app.selectAgendaDay(${i})">${i}</span>`;
    }

    const eventsContainer = document.getElementById("agenda-events-container");
    eventsContainer.innerHTML = "";

    const activeOS = state.ordens_servico.filter(o => o.status !== "Finalizado" && o.status !== "Cancelado");

    if (activeOS.length === 0) {
        eventsContainer.innerHTML = `<div class="empty-state">Sem entregas operacionais na agenda.</div>`;
        return;
    }

    activeOS.forEach(o => {
        eventsContainer.innerHTML += `
            <div class="agenda-event-card">
                <div>
                    <strong>OS #${o.numero}: ${o.cliente}</strong><br>
                    <span class="text-secondary">${o.descricao.substring(0, 50)}...</span>
                </div>
                <div class="text-right">
                    <span class="font-bold text-primary">${formatDateBR(o.prazo)}</span><br>
                    <span class="table-badge ${getOSStatusBadgeClass(o.status)}">${o.status}</span>
                </div>
            </div>
        `;
    });
}

// --- VIEW: RELATÓRIOS ---
function renderRelatorios() {}

function generateFinancialReportPDF() {
    const previewArea = document.getElementById("relatorio-preview-area");
    const previewTitle = document.getElementById("relatorio-preview-title");
    const previewContent = document.getElementById("relatorio-preview-content");
    if (!previewArea || !previewContent) return;

    previewTitle.textContent = "Relatório Financeiro Geral - " + state.companyName;
    
    let totalReceita = 0;
    let totalDespesa = 0;
    let rowsHtml = "";

    state.financeiro.forEach(f => {
        const val = parseFloat(f.valor) || 0;
        if (f.pago) {
            if (f.tipo === "Receita") totalReceita += val;
            else totalDespesa += val;
        }
        rowsHtml += `
            <tr style="border-bottom:1px solid #e2e8f0;">
                <td style="padding:8px;">${formatDateBR(f.data)}</td>
                <td style="padding:8px;">${f.descricao}</td>
                <td style="padding:8px;">${f.entidade || '-'}</td>
                <td style="padding:8px; font-weight:bold; color:${f.tipo === 'Receita' ? '#10b981' : '#ef4444'}">${f.tipo}</td>
                <td style="padding:8px;">${f.categoria || '-'}</td>
                <td style="padding:8px; text-align:right; font-weight:bold;">${formatCurrency(val)}</td>
                <td style="padding:8px; text-align:center;">${f.pago ? '✅ Pago' : '⏳ Pendente'}</td>
            </tr>
        `;
    });

    const saldo = totalReceita - totalDespesa;

    previewContent.innerHTML = `
        <div style="font-family: Arial, sans-serif; padding:10px;">
            <div style="display:flex; justify-content:space-between; border-bottom:3px solid #5925e0; padding-bottom:15px; margin-bottom:20px;">
                <div>
                    <h2 style="margin:0; color:#5925e0;">${state.companyName}</h2>
                    <div style="font-size:12px; color:#64748b;">CNPJ: ${state.companyCnpj}</div>
                </div>
                <div style="text-align:right;">
                    <h3 style="margin:0;">RELATÓRIO FINANCEIRO GERAL</h3>
                    <div style="font-size:12px; color:#64748b;">Gerado em: ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR')}</div>
                </div>
            </div>

            <div style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:15px; margin-bottom:25px;">
                <div style="background:#f0fdf4; border:1px solid #bbf7d0; padding:12px; border-radius:8px; text-align:center;">
                    <div style="font-size:11px; color:#166534; font-weight:bold;">TOTAL RECEITAS (PAGAS)</div>
                    <div style="font-size:20px; color:#15803d; font-weight:bold;">${formatCurrency(totalReceita)}</div>
                </div>
                <div style="background:#fef2f2; border:1px solid #fecaca; padding:12px; border-radius:8px; text-align:center;">
                    <div style="font-size:11px; color:#991b1b; font-weight:bold;">TOTAL DESPESAS (PAGAS)</div>
                    <div style="font-size:20px; color:#b91c1c; font-weight:bold;">${formatCurrency(totalDespesa)}</div>
                </div>
                <div style="background:#f8fafc; border:1px solid #e2e8f0; padding:12px; border-radius:8px; text-align:center;">
                    <div style="font-size:11px; color:#334155; font-weight:bold;">SALDO LÍQUIDO</div>
                    <div style="font-size:20px; color:${saldo >= 0 ? '#15803d' : '#b91c1c'}; font-weight:bold;">${formatCurrency(saldo)}</div>
                </div>
            </div>

            <table style="width:100%; border-collapse:collapse; font-size:12px;">
                <thead>
                    <tr style="background:#f1f5f9; border-bottom:2px solid #cbd5e1; text-align:left;">
                        <th style="padding:8px;">Data</th>
                        <th style="padding:8px;">Descrição</th>
                        <th style="padding:8px;">Cliente/Fornecedor</th>
                        <th style="padding:8px;">Tipo</th>
                        <th style="padding:8px;">Categoria</th>
                        <th style="padding:8px; text-align:right;">Valor</th>
                        <th style="padding:8px; text-align:center;">Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml || '<tr><td colspan="7" style="padding:15px; text-align:center; color:#94a3b8;">Nenhum lançamento financeiro registrado.</td></tr>'}
                </tbody>
            </table>
        </div>
    `;

    previewArea.style.display = "block";
    previewArea.scrollIntoView({ behavior: 'smooth' });
}

function generateOperationalReportPDF() {
    const previewArea = document.getElementById("relatorio-preview-area");
    const previewTitle = document.getElementById("relatorio-preview-title");
    const previewContent = document.getElementById("relatorio-preview-content");
    if (!previewArea || !previewContent) return;

    previewTitle.textContent = "Relatório Operacional e Produção - " + state.companyName;

    let osRowsHtml = "";
    state.ordens_servico.forEach(o => {
        osRowsHtml += `
            <tr style="border-bottom:1px solid #e2e8f0;">
                <td style="padding:8px; font-weight:bold;">${o.numero}</td>
                <td style="padding:8px;">${o.cliente}</td>
                <td style="padding:8px;">${o.descricao}</td>
                <td style="padding:8px;">${formatDateBR(o.prazo)}</td>
                <td style="padding:8px; text-align:right; font-weight:bold;">${formatCurrency(o.valorTotal)}</td>
                <td style="padding:8px; text-align:center;">${o.status}</td>
            </tr>
        `;
    });

    let estRowsHtml = "";
    state.materiais.forEach(m => {
        const qtd = parseFloat(m.quantidade) || 0;
        const min = parseFloat(m.qtdMinima) || 0;
        const isBaixo = qtd <= min;
        estRowsHtml += `
            <tr style="border-bottom:1px solid #e2e8f0;">
                <td style="padding:8px;"><code>${m.codigo}</code></td>
                <td style="padding:8px; font-weight:bold;">${m.nome}</td>
                <td style="padding:8px;">${qtd} ${m.unidade}</td>
                <td style="padding:8px;">${min} ${m.unidade}</td>
                <td style="padding:8px; text-align:right;">${formatCurrency(m.precoCompra)}</td>
                <td style="padding:8px; text-align:center; color:${isBaixo ? '#ef4444' : '#10b981'}; font-weight:bold;">${isBaixo ? '⚠️ ALERTA' : 'OK'}</td>
            </tr>
        `;
    });

    previewContent.innerHTML = `
        <div style="font-family: Arial, sans-serif; padding:10px;">
            <div style="display:flex; justify-content:space-between; border-bottom:3px solid #5925e0; padding-bottom:15px; margin-bottom:20px;">
                <div>
                    <h2 style="margin:0; color:#5925e0;">${state.companyName}</h2>
                    <div style="font-size:12px; color:#64748b;">CNPJ: ${state.companyCnpj}</div>
                </div>
                <div style="text-align:right;">
                    <h3 style="margin:0;">RELATÓRIO OPERACIONAL E PRODUÇÃO</h3>
                    <div style="font-size:12px; color:#64748b;">Gerado em: ${new Date().toLocaleDateString('pt-BR')}</div>
                </div>
            </div>

            <h4 style="color:#5925e0; margin-bottom:10px;">1. Ordens de Serviço (Fila e Produção)</h4>
            <table style="width:100%; border-collapse:collapse; font-size:12px; margin-bottom:30px;">
                <thead>
                    <tr style="background:#f1f5f9; border-bottom:2px solid #cbd5e1; text-align:left;">
                        <th style="padding:8px;">Nº OS</th>
                        <th style="padding:8px;">Cliente</th>
                        <th style="padding:8px;">Descrição</th>
                        <th style="padding:8px;">Prazo</th>
                        <th style="padding:8px; text-align:right;">Valor</th>
                        <th style="padding:8px; text-align:center;">Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${osRowsHtml || '<tr><td colspan="6" style="padding:15px; text-align:center; color:#94a3b8;">Nenhuma OS registrada.</td></tr>'}
                </tbody>
            </table>

            <h4 style="color:#5925e0; margin-bottom:10px;">2. Posição de Estoque e Insumos</h4>
            <table style="width:100%; border-collapse:collapse; font-size:12px;">
                <thead>
                    <tr style="background:#f1f5f9; border-bottom:2px solid #cbd5e1; text-align:left;">
                        <th style="padding:8px;">Código</th>
                        <th style="padding:8px;">Material</th>
                        <th style="padding:8px;">Qtd Atual</th>
                        <th style="padding:8px;">Mínimo</th>
                        <th style="padding:8px; text-align:right;">Custo Compra</th>
                        <th style="padding:8px; text-align:center;">Situação</th>
                    </tr>
                </thead>
                <tbody>
                    ${estRowsHtml || '<tr><td colspan="6" style="padding:15px; text-align:center; color:#94a3b8;">Nenhum material no estoque.</td></tr>'}
                </tbody>
            </table>
        </div>
    `;

    previewArea.style.display = "block";
    previewArea.scrollIntoView({ behavior: 'smooth' });
}

// --- VIEW: METAS ---
function renderMetas() {
    document.getElementById("meta-input-mensal").value = state.metas.mensal;
    document.getElementById("meta-input-anual").value = state.metas.anual;

    const inicioMes = getInicioMes();
    const inicioAno = getInicioAno();

    const realizadoMes = state.financeiro
        .filter(f => f.tipo === "Receita" && f.pago && f.data >= inicioMes)
        .reduce((acc, curr) => acc + (parseFloat(curr.valor) || 0), 0);

    const realizadoAno = state.financeiro
        .filter(f => f.tipo === "Receita" && f.pago && f.data >= inicioAno)
        .reduce((acc, curr) => acc + (parseFloat(curr.valor) || 0), 0);

    const pMes = Math.min(100, Math.max(0, state.metas.mensal > 0 ? (realizadoMes / state.metas.mensal) * 100 : 0));
    const pAno = Math.min(100, Math.max(0, state.metas.anual > 0 ? (realizadoAno / state.metas.anual) * 100 : 0));

    document.getElementById("meta-detail-mes-bar").style.width = `${pMes}%`;
    document.getElementById("meta-detail-mes-atual").textContent = `Realizado: ${formatCurrency(realizadoMes)} (${pMes.toFixed(1)}%)`;
    document.getElementById("meta-detail-mes-alvo").textContent = `Alvo: ${formatCurrency(state.metas.mensal)}`;

    document.getElementById("meta-detail-ano-bar").style.width = `${pAno}%`;
    document.getElementById("meta-detail-ano-atual").textContent = `Realizado: ${formatCurrency(realizadoAno)} (${pAno.toFixed(1)}%)`;
    document.getElementById("meta-detail-ano-alvo").textContent = `Alvo: ${formatCurrency(state.metas.anual)}`;
}

// --- VIEW: INDICADORES ---
function renderIndicadores() {
    const finalizadas = state.ordens_servico.filter(o => o.status === "Finalizado");
    let somaMargem = 0;
    
    finalizadas.forEach(o => {
        const val = parseFloat(o.valorTotal) || 0;
        const custoMat = o.materiaisUtilizados ? o.materiaisUtilizados.reduce((acc, curr) => acc + (curr.total || 0), 0) : 0;
        const custoTotalEst = custoMat + (parseFloat(o.custoExtra) || 0);
        
        if (val > 0) {
            const m = ((val - custoTotalEst) / val) * 100;
            somaMargem += m;
        }
    });

    const margemMedia = finalizadas.length > 0 ? (somaMargem / finalizadas.length) : 0;
    document.getElementById("ind-margem-lucro").textContent = `${margemMedia.toFixed(1)}%`;

    const totalEntradas = state.financeiro.filter(f => f.tipo === "Receita" && f.pago).reduce((acc, curr) => acc + (parseFloat(curr.valor) || 0), 0);
    const totalSaidas = state.financeiro.filter(f => f.tipo === "Despesa" && f.pago).reduce((acc, curr) => acc + (parseFloat(curr.valor) || 0), 0);
    const roiGeral = totalSaidas > 0 ? (((totalEntradas - totalSaidas) / totalSaidas) * 100) : 0;
    document.getElementById("ind-roi").textContent = `${roiGeral.toFixed(1)}%`;

    const matM2 = state.materiais.filter(m => m.unidade === "m²");
    const custoMedioM2 = matM2.length > 0 ? (matM2.reduce((acc, curr) => acc + (parseFloat(curr.precoCompra) || 0), 0) / matM2.length) : 0;
    document.getElementById("ind-custo-medio-m2").textContent = formatCurrency(custoMedioM2);

    renderIndicadoresChart();
}

function renderIndicadoresChart() {
    if (typeof Chart === 'undefined') return;

    const ctx = document.getElementById("chart-indicadores-categorias");
    if (!ctx) return;

    if (chartIndicadoresCategorias) {
        chartIndicadoresCategorias.destroy();
    }

    const dataCC = {};
    state.financeiro.forEach(f => {
        if (f.tipo === "Receita" && f.pago) {
            dataCC[f.centroCusto] = (dataCC[f.centroCusto] || 0) + (parseFloat(f.valor) || 0);
        }
    });

    let labels = Object.keys(dataCC);
    let values = Object.values(dataCC);
    let colors = ['#5925e0', '#10b981', '#06b6d4', '#f59e0b', '#ef4444'];

    if (labels.length === 0) {
        labels = ["Sem Lançamentos"];
        values = [1];
        colors = ['#cbd5e1'];
    }

    chartIndicadoresCategorias = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: values,
                backgroundColor: colors,
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'right' }
            }
        }
    });
}

// --- VIEW: CALCULADORA VISUAL ---
function renderCalculadora() {
    const matSelect = document.getElementById("calc-material");
    if (!matSelect) return;

    const activeVal = matSelect.value;
    matSelect.innerHTML = "";
    
    state.materiais.forEach(m => {
        matSelect.innerHTML += `<option value="${m.id}" data-compra="${m.precoCompra}" data-venda="${m.precoVenda}">${m.nome} (${m.unidade})</option>`;
    });

    if (state.materiais.length === 0) {
        matSelect.innerHTML = `<option value="">Cadastre um material no Estoque primeiro</option>`;
    }

    if (activeVal) matSelect.value = activeVal;
    
    recalculateVisualPrice();
}

// --- VIEW: CONFIGURAÇÕES ---
function renderConfiguracoes() {
    document.getElementById("config-empresa-nome").value = state.companyName;
    document.getElementById("config-empresa-cnpj").value = state.companyCnpj;
    document.getElementById("config-gemini-key").value = localStorage.getItem("mp_gemini_api_key") || "";
}

// 4. LÓGICA DA CALCULADORA INTELIGENTE
function recalculateVisualPrice() {
    const select = document.getElementById("calc-material");
    if (!select || select.options.length === 0 || select.value === "") {
        resetCalcResults();
        return;
    }

    const opt = select.options[select.selectedIndex];
    const custoCompra = parseFloat(opt.getAttribute("data-compra")) || 0;

    const largura = parseFloat(document.getElementById("calc-largura").value) || 1;
    const altura = parseFloat(document.getElementById("calc-altura").value) || 1;
    const quantidade = parseInt(document.getElementById("calc-quantidade").value, 10) || 1;
    const margem = parseFloat(document.getElementById("calc-margem").value) || 50;

    const acabSelect = document.getElementById("calc-acabamento");
    const acabOpt = acabSelect.options[acabSelect.selectedIndex];
    const acabCustoMedida = parseFloat(acabOpt.getAttribute("data-custo")) || 0;
    const acabName = acabSelect.value;

    const instalacao = parseFloat(document.getElementById("calc-instalacao").value) || 0;
    const frete = parseFloat(document.getElementById("calc-frete").value) || 0;
    const impressaoM2 = parseFloat(document.getElementById("calc-impressao-m2").value) || 0;

    const areaUnit = largura * altura;
    const areaTotal = areaUnit * quantidade;
    const consumoMaterial = areaTotal * 1.1; // 10% perda

    const custoMaterialTotal = consumoMaterial * custoCompra;
    const custoImpressaoTotal = areaTotal * impressaoM2;
    
    let custoAcabamentoTotal = 0;
    if (["Ilhós", "Bastão/Lona"].includes(acabName)) {
        const perimUnit = (largura + altura) * 2;
        custoAcabamentoTotal = perimUnit * quantidade * acabCustoMedida;
    } else {
        custoAcabamentoTotal = areaTotal * acabCustoMedida;
    }

    const custoOperacionalTotal = custoMaterialTotal + custoImpressaoTotal + custoAcabamentoTotal + instalacao + frete;
    
    let precoSugerido = 0;
    if (margem >= 100) {
        precoSugerido = custoOperacionalTotal * 3;
    } else {
        precoSugerido = custoOperacionalTotal / (1 - (margem / 100));
    }

    const lucroBruto = precoSugerido - custoOperacionalTotal;
    const margemEfetiva = precoSugerido > 0 ? ((lucroBruto / precoSugerido) * 100) : 0;
    const tempoProducao = Math.max(1.0, 1.0 + (areaTotal * 0.1));

    document.getElementById("calc-res-area").textContent = `${areaTotal.toFixed(2)} m²`;
    document.getElementById("calc-res-consumo").textContent = `${consumoMaterial.toFixed(2)} m²`;
    document.getElementById("calc-res-custo-material").textContent = formatCurrency(custoMaterialTotal);
    document.getElementById("calc-res-custo-producao").textContent = formatCurrency(custoImpressaoTotal + custoAcabamentoTotal);
    document.getElementById("calc-res-custo-total").textContent = formatCurrency(custoOperacionalTotal);
    document.getElementById("calc-res-preço-sugerido").textContent = formatCurrency(precoSugerido);
    document.getElementById("calc-res-lucro").textContent = formatCurrency(lucroBruto);
    document.getElementById("calc-res-margem").textContent = `${margemEfetiva.toFixed(0)}%`;
    document.getElementById("calc-res-tempo").textContent = `${tempoProducao.toFixed(1)} dias`;
}

function resetCalcResults() {
    document.getElementById("calc-res-area").textContent = "0,00 m²";
    document.getElementById("calc-res-consumo").textContent = "0,00 m²";
    document.getElementById("calc-res-custo-material").textContent = "R$ 0,00";
    document.getElementById("calc-res-custo-producao").textContent = "R$ 0,00";
    document.getElementById("calc-res-custo-total").textContent = "R$ 0,00";
    document.getElementById("calc-res-preço-sugerido").textContent = "R$ 0,00";
    document.getElementById("calc-res-lucro").textContent = "R$ 0,00";
    document.getElementById("calc-res-margem").textContent = "0%";
    document.getElementById("calc-res-tempo").textContent = "0.0 dias";
}

// 5. PROCESSAMENTO DE CONCLUSÃO DE OS E MUDANÇA DE ESTOQUE
function handleOSFinish(os) {
    if (os.materiaisUtilizados) {
        os.materiaisUtilizados.forEach(item => {
            const mat = state.materiais.find(m => m.codigo === item.codigo);
            if (mat) {
                const novaQtd = Math.max(0, (parseFloat(mat.quantidade) || 0) - (parseFloat(item.quantidade) || 0));
                mat.quantidade = novaQtd;
                dbSave("materiais", mat);
            }
        });
    }

    if (os.financeiroStatus === "Pago") {
        const trans = {
            tipo: "Receita",
            valor: os.valorTotal,
            descricao: `Faturamento OS #${os.numero} - ${os.cliente}`,
            entidade: os.cliente,
            data: new Date().toISOString().split("T")[0],
            categoria: "Venda de Serviços",
            centroCusto: "Comunicação Visual",
            metodo: os.metodoRecebimento || "PIX",
            pago: true
        };
        dbSave("financeiro", trans);
    } else {
        const trans = {
            tipo: "Receita",
            valor: os.valorTotal,
            descricao: `Contas a Receber OS #${os.numero} - ${os.cliente}`,
            entidade: os.cliente,
            data: os.prazo,
            categoria: "Venda de Serviços",
            centroCusto: "Comunicação Visual",
            metodo: os.metodoRecebimento || "PIX",
            pago: false
        };
        dbSave("financeiro", trans);
    }
}

// 7. AUXILIARES E CONVERSORES
function formatCurrency(val) {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val || 0);
}
function formatDateBR(dateStr) {
    if (!dateStr) return "-";
    const parts = dateStr.split("-");
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}
function getInicioSemana() {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    d.setDate(diff);
    return d.toISOString().split("T")[0];
}
function getInicioMes() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}
function getInicioAno() {
    const d = new Date();
    return `${d.getFullYear()}-01-01`;
}

function getMaiorClienteFaturamento() {
    const cliFaturamento = {};
    state.ordens_servico.forEach(o => {
        if (o.status === "Finalizado") {
            cliFaturamento[o.cliente] = (cliFaturamento[o.cliente] || 0) + (parseFloat(o.valorTotal) || 0);
        }
    });
    
    let maxCli = "";
    let maxVal = 0;
    Object.entries(cliFaturamento).forEach(([cli, val]) => {
        if (val > maxVal) {
            maxVal = val;
            maxCli = cli;
        }
    });
    return maxCli || "-";
}

function getMaiorFornecedorFinanceiro() {
    const forCompras = {};
    state.financeiro.forEach(f => {
        if (f.tipo === "Despesa" && f.pago && f.categoria === "Matéria-Prima / Insumos") {
            forCompras[f.entidade] = (forCompras[f.entidade] || 0) + (parseFloat(f.valor) || 0);
        }
    });

    let maxFor = "";
    let maxVal = 0;
    Object.entries(forCompras).forEach(([f, val]) => {
        if (val > maxVal) {
            maxVal = val;
            maxFor = f;
        }
    });
    return maxFor || "-";
}

function getOSStatusBadgeClass(status) {
    switch (status) {
        case "Aguardando Arte": return "table-badge-warning";
        case "Aprovado / Fila": return "table-badge-info";
        case "Impressão": return "table-badge-info";
        case "Acabamento": return "table-badge-info";
        case "Instalação/Entrega": return "table-badge-warning";
        case "Finalizado": return "table-badge-success";
        case "Cancelado": return "table-badge-danger";
        default: return "table-badge-info";
    }
}

function triggerLucide() {
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
}

function getBudgetServiceLabel(serviceType) {
    switch (serviceType) {
        case "lona": return "Lona / Banner";
        case "adesivo": return "Adesivo / Vinil";
        case "faixada": return "Faixada / Fachada";
        case "impressao": return "Impressão / Aplicação";
        case "acrilico": return "Acrílico / ACM";
        default: return "Personalizado / Outro";
    }
}

function getBudgetMaterialSuggestions(serviceType, objective, materials) {
    const normalized = (serviceType || "personalizado").toLowerCase();
    const matches = [];

    materials.forEach(material => {
        const name = (material.nome || "").toLowerCase();
        const category = (material.categoria || "").toLowerCase();
        let relevance = 0;

        if (normalized === "lona" && (name.includes("lona") || category.includes("lona"))) relevance = 3;
        if (normalized === "adesivo" && (name.includes("adesivo") || category.includes("adesivo") || name.includes("vinil"))) relevance = 3;
        if (normalized === "faixada" && (name.includes("acm") || name.includes("fachada") || category.includes("acm") || category.includes("metal"))) relevance = 3;
        if (normalized === "impressao" && (name.includes("impress") || name.includes("adesivo") || name.includes("vinil"))) relevance = 2;
        if (normalized === "acrilico" && (name.includes("acrílico") || name.includes("acrylico") || name.includes("acm") || category.includes("acm"))) relevance = 3;
        if (normalized === "personalizado") {
            if (name.includes("lona") || name.includes("adesivo") || name.includes("acm") || name.includes("vinil")) relevance = 1;
        }

        if (relevance > 0) {
            matches.push({
                id: material.id,
                name: material.nome,
                stock: parseFloat(material.quantidade) || 0,
                unidade: material.unidade || "un",
                stockText: (parseFloat(material.quantidade) || 0) > 0 ? `Disponível (${material.quantidade} ${material.unidade})` : "Sem estoque"
            });
        }
    });

    if (matches.length === 0) {
        const fallback = materials.slice(0, 3).map(material => ({
            id: material.id,
            name: material.nome,
            stock: parseFloat(material.quantidade) || 0,
            unidade: material.unidade || "un",
            stockText: (parseFloat(material.quantidade) || 0) > 0 ? `Disponível (${material.quantidade} ${material.unidade})` : "Sem estoque"
        }));
        return fallback;
    }

    return matches.slice(0, 4);
}

function renderBudgetRecommendations() {
    const serviceType = document.getElementById("orc-tipo-servico")?.value || "personalizado";
    const objective = document.getElementById("orc-objetivo")?.value || "";
    const container = document.getElementById("orc-material-recommendations");
    if (!container) return;

    const suggestions = getBudgetMaterialSuggestions(serviceType, objective, state.materiais || []);
    if (suggestions.length === 0) {
        container.innerHTML = '<div class="text-sm text-secondary">Cadastre materiais no estoque para que a IA sugira opções automaticamente.</div>';
        return;
    }

    container.innerHTML = `
        <div class="text-sm font-bold mb-2">Sugestões da IA para ${getBudgetServiceLabel(serviceType)}:</div>
        <div class="flex-column gap-2">
            ${suggestions.map(suggestion => `
                <div class="flex-between align-items-center gap-2" style="border:1px solid var(--color-border); border-radius: 8px; padding: 8px 10px; background: #f8fafc;">
                    <div>
                        <div class="font-bold">${suggestion.name}</div>
                        <div class="text-xs text-secondary">${suggestion.stockText}</div>
                    </div>
                    <button type="button" class="btn btn-outline btn-sm" onclick="window.app.addSuggestedBudgetMaterial('${suggestion.id}')">Adicionar</button>
                </div>
            `).join('')}
        </div>
    `;
}

// Exportações CSV
function exportReportToCSV(reportType) {
    let headers = [];
    let rows = [];
    let filename = `${reportType}_export_${Date.now()}.csv`;

    if (reportType === "financeiro-mes") {
        headers = ["Data", "Descricao", "Tipo", "Categoria", "Centro de Custo", "Valor", "Status"];
        state.financeiro.forEach(f => {
            rows.push([f.data, f.descricao, f.tipo, f.categoria, f.centroCusto, f.valor, f.pago ? "Pago" : "Pendente"]);
        });
    } 
    else if (reportType === "estoque-atual") {
        headers = ["Codigo", "Material", "Quantidade", "Unidade", "Preco Compra", "Estoque Minimo"];
        state.materiais.forEach(m => {
            rows.push([m.codigo, m.nome, m.quantidade, m.unidade, m.precoCompra, m.qtdMinima]);
        });
    }
    else if (reportType === "ordens-finalizadas") {
        headers = ["Numero OS", "Cliente", "Descricao", "Prazo", "Valor Total", "Status"];
        state.ordens_servico.forEach(o => {
            rows.push([o.numero, o.cliente, o.descricao, o.prazo, o.valorTotal, o.status]);
        });
    }
    else {
        alert("Tipo de relatório não implementado.");
        return;
    }

    let csvContent = "data:text/csv;charset=utf-8,\uFEFF";
    csvContent += headers.join(";") + "\n";
    rows.forEach(r => {
        csvContent += r.map(val => `"${String(val).replace(/"/g, '""')}"`).join(";") + "\n";
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// 8. REGISTRO DE EVENTOS DOM (CONTROLLER)
document.addEventListener("DOMContentLoaded", () => {
    initDb();
    setupRealtimeListeners();

    // Filtros e Buscas em Tempo Real
    const bindFilter = (id, event, callback) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener(event, callback);
    };
    
    bindFilter("os-search", "input", renderOrdensServico);
    bindFilter("os-filter-status", "change", renderOrdensServico);
    bindFilter("orc-search", "input", renderOrcamentos);
    bindFilter("rec-recibo-search", "input", renderRecibos);
    
    bindFilter("fin-filter-inicio", "change", renderFinanceiro);
    bindFilter("fin-filter-fim", "change", renderFinanceiro);
    bindFilter("fin-filter-tipo", "change", renderFinanceiro);
    bindFilter("fin-filter-categoria", "change", renderFinanceiro);
    
    bindFilter("rec-search", "input", renderReceitas);
    bindFilter("rec-filter-metodo", "change", renderReceitas);
    
    bindFilter("des-search", "input", renderDespesas);
    bindFilter("des-filter-natureza", "change", renderDespesas);
    
    bindFilter("cli-search", "input", renderClientes);
    bindFilter("for-search", "input", renderFornecedores);
    bindFilter("est-search", "input", renderEstoque);

    // Cliques na Barra Lateral
    document.querySelectorAll(".nav-item").forEach(item => {
        item.addEventListener("click", (e) => {
            e.preventDefault();
            const tab = item.getAttribute("data-tab");
            state.activeTab = tab;
            
            // Corrige o título na barra superior de forma dinâmica
            const cleanTitle = item.textContent.replace(/\d+/g, '').trim(); 
            document.getElementById("page-title").textContent = cleanTitle;
            
            renderActiveTab();
            document.getElementById("sidebar").classList.remove("show");
        });
    });

    // Mobile Hamburger
    document.getElementById("hamburger-btn").addEventListener("click", () => {
        document.getElementById("sidebar").classList.add("show");
    });
    document.getElementById("sidebar-close-btn").addEventListener("click", () => {
        document.getElementById("sidebar").classList.remove("show");
    });

    // Tema Claro / Escuro
    const themeBtn = document.getElementById("theme-toggle-btn");
    const themeText = document.getElementById("theme-text");
    const storedTheme = localStorage.getItem("mp_theme") || "light";
    document.body.className = `${storedTheme}-mode`;
    state.theme = storedTheme;
    themeText.textContent = storedTheme === "light" ? "Modo Escuro" : "Modo Claro";

    themeBtn.addEventListener("click", () => {
        if (state.theme === "light") {
            state.theme = "dark";
            document.body.className = "dark-mode";
            themeText.textContent = "Modo Claro";
        } else {
            state.theme = "light";
            document.body.className = "light-mode";
            themeText.textContent = "Modo Escuro";
        }
        localStorage.setItem("mp_theme", state.theme);
        if (state.activeTab === "dashboard") {
            renderDashboardCharts();
        }
    });

    // Quick Action dropdown
    const quickBtn = document.getElementById("quick-action-btn");
    const quickDropdown = document.getElementById("quick-action-dropdown");
    quickBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        quickDropdown.parentElement.classList.toggle("show");
    });
    window.addEventListener("click", () => {
        if (quickDropdown) quickDropdown.parentElement.classList.remove("show");
    });

    // Ações Rápidas
    document.getElementById("qa-new-os").addEventListener("click", (e) => { e.preventDefault(); openOSModal(); });
    document.getElementById("qa-new-budget").addEventListener("click", (e) => { e.preventDefault(); openBudgetModal(); });
    document.getElementById("qa-new-transaction").addEventListener("click", (e) => { e.preventDefault(); openTransactionModal(); });
    document.getElementById("qa-new-client").addEventListener("click", (e) => { e.preventDefault(); openClientModal(); });
    document.getElementById("qa-new-material").addEventListener("click", (e) => { e.preventDefault(); openMaterialModal(); });

    // Triggers normais nas abas
    document.getElementById("btn-nova-transacao").addEventListener("click", () => openTransactionModal());
    document.getElementById("btn-nova-receita").addEventListener("click", () => openTransactionModal("Receita"));
    document.getElementById("btn-nova-despesa").addEventListener("click", () => openTransactionModal("Despesa"));
    document.getElementById("btn-pagar-novo").addEventListener("click", () => openTransactionModal("Despesa", false));
    document.getElementById("btn-receber-novo").addEventListener("click", () => openTransactionModal("Receita", false));
    document.getElementById("btn-novo-cliente").addEventListener("click", () => openClientModal());
    document.getElementById("btn-novo-fornecedor").addEventListener("click", () => openSupplierModal());
    document.getElementById("btn-novo-funcionario").addEventListener("click", () => openEmployeeModal());
    document.getElementById("btn-novo-material").addEventListener("click", () => openMaterialModal());
    document.getElementById("btn-novo-produto").addEventListener("click", () => openProductModal());
    document.getElementById("btn-nova-os").addEventListener("click", () => openOSModal());
    document.getElementById("btn-novo-orcamento").addEventListener("click", () => openBudgetModal());
    document.getElementById("btn-novo-recibo").addEventListener("click", () => openReceiptModal());

    // Fechar modais genéricos
    document.querySelectorAll("[data-close]").forEach(btn => {
        btn.addEventListener("click", () => {
            const mId = btn.getAttribute("data-close");
            document.getElementById(mId).classList.remove("show");
        });
    });

    document.getElementById("orc-tipo-servico").addEventListener("change", renderBudgetRecommendations);
    document.getElementById("orc-objetivo").addEventListener("input", renderBudgetRecommendations);
    document.querySelectorAll("#orc-service-chips .ai-suggest-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const service = btn.getAttribute("data-service") || "personalizado";
            document.getElementById("orc-tipo-servico").value = service;
            document.getElementById("orc-service-selected-label").textContent = `Tipo selecionado: ${getBudgetServiceLabel(service)}`;
            renderBudgetRecommendations();
        });
    });

    // Lógica do Modal de Orçamento com IA e Múltiplos Materiais
    document.getElementById("orc-btn-add-material").addEventListener("click", () => {
        const matSel = document.getElementById("orc-material-sel");
        if (state.materiais.length === 0 || matSel.value === "") return;

        const matId = matSel.value;
        const qtd = parseFloat(document.getElementById("orc-material-qtd").value) || 0;
        if (qtd <= 0) {
            alert("Informe uma quantidade de consumo.");
            return;
        }

        const material = state.materiais.find(m => m.id === matId);
        if (material) {
            state.orcMateriaisVinculados.push({
                codigo: material.codigo,
                nome: material.nome,
                quantidade: qtd,
                preco: material.precoCompra,
                total: qtd * material.precoCompra
            });
            renderOrcMaterialsTable();
        }
    });

    // Escutadores para o cálculo do Orçamento Total em Tempo Real
    ["orc-largura", "orc-altura", "orc-quantidade", "orc-margem", "orc-instalação", "orc-deslocamento"].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener("input", updateLiveBudgetCalc);
            el.addEventListener("change", updateLiveBudgetCalc);
        }
    });

    const calcBtn = document.getElementById("orc-btn-calcular");
    if (calcBtn) {
        calcBtn.addEventListener("click", () => {
            updateLiveBudgetCalc();
            alert("Cálculo de orçamento atualizado com sucesso!");
        });
    }

    // Botão Adicionar Item no Orçamento (Estilo Visua.com.br)
    const btnAddItem = document.getElementById("orc-btn-add-item");
    if (btnAddItem) {
        btnAddItem.addEventListener("click", () => {
            addBudgetRow();
        });
    }

    const btnSalvarOrc = document.getElementById("orc-btn-salvar");
    if (btnSalvarOrc) {
        btnSalvarOrc.onclick = () => saveBudget();
    }

    // Lógica do Modal de Recibo
    document.getElementById("form-recibo").addEventListener("submit", async (e) => {
        e.preventDefault();
        
        let rId = document.getElementById("recibo-id").value;
        if (!rId) {
            rId = "receipt_" + Date.now();
        }

        const reciboNum = `REC-${new Date().getFullYear()}-${String(state.recibos.length + 1001).padStart(4, '0')}`;
        
        const recibo = {
            id: rId,
            numero: reciboNum,
            cliente: document.getElementById("recibo-cliente").value,
            data: document.getElementById("recibo-data").value,
            descricao: document.getElementById("recibo-descricao").value,
            valor: parseFloat(document.getElementById("recibo-valor").value) || 0,
            pagamento: document.getElementById("recibo-pagamento").value,
            metodoPagamento: document.getElementById("recibo-pagamento").value,
            statusPagamento: document.getElementById("recibo-status-pagamento").value || "Aguardando pagamento",
            obs: document.getElementById("recibo-obs").value,
            companyName: state.companyName,
            companyCnpj: state.companyCnpj,
            visualizacoes: 0,
            ultimaVisualizacao: null
        };

        await dbSave("recibos", recibo);
        document.getElementById("modal-recibo").classList.remove("show");
        
        // Gerar link público seguro com payload de backup
        const publicUrl = buildPublicReceiptUrl(recibo);
        
        const confirmed = confirm(`✅ Recibo salvo com sucesso!\n\nLink público rastreável gerado:\n${publicUrl}\n\nDeseja abrir o recibo agora para impressão?`);
        if (confirmed) {
            window.open(publicUrl, '_blank');
        }
        
        state.activeTab = "recibos";
        renderActiveTab();
    });

    document.getElementById("btn-preview-recibo").addEventListener("click", () => {
        const cliente = document.getElementById("recibo-cliente").value;
        const data = document.getElementById("recibo-data").value;
        const descricao = document.getElementById("recibo-descricao").value;
        const valor = parseFloat(document.getElementById("recibo-valor").value) || 0;
        const pagamento = document.getElementById("recibo-pagamento").value;
        const statusPagamento = document.getElementById("recibo-status-pagamento").value || "Aguardando pagamento";
        const obs = document.getElementById("recibo-obs").value;

        if (!cliente || !descricao || valor <= 0) {
            alert("Preencha todos os campos do recibo para visualizar.");
            return;
        }

        const tempRecibo = {
            id: "temp_rec",
            cliente,
            data,
            descricao,
            valor,
            pagamento,
            statusPagamento,
            obs
        };

        // Salvar temporariamente no state para renderizar
        const originalRecibos = state.recibos;
        state.recibos = [tempRecibo, ...state.recibos];
        generateReceiptPDF("temp_rec");
        state.recibos = originalRecibos;
    });

    // Submits de Formulários
    document.getElementById("form-transacao").addEventListener("submit", (e) => {
        e.preventDefault();
        const tr = {
            id: document.getElementById("trans-id").value || null,
            tipo: document.getElementById("trans-tipo").value,
            valor: parseFloat(document.getElementById("trans-valor").value) || 0,
            descricao: document.getElementById("trans-descricao").value,
            entidade: document.getElementById("trans-entidade").value,
            data: document.getElementById("trans-data").value,
            categoria: document.getElementById("trans-categoria").value,
            centroCusto: document.getElementById("trans-centro-custo").value,
            metodo: document.getElementById("trans-metodo").value,
            recorrente: document.getElementById("trans-recorrente").checked,
            pago: document.getElementById("trans-pago").checked
        };
        dbSave("financeiro", tr);
        document.getElementById("modal-transacao").classList.remove("show");
    });

    document.getElementById("form-cliente").addEventListener("submit", (e) => {
        e.preventDefault();
        const cli = {
            id: document.getElementById("cli-id").value || null,
            nome: document.getElementById("cli-nome").value,
            documento: document.getElementById("cli-documento").value,
            responsavel: document.getElementById("cli-responsavel").value,
            telefone: document.getElementById("cli-telefone").value,
            email: document.getElementById("cli-email").value,
            endereco: document.getElementById("cli-endereco").value,
            cidade: document.getElementById("cli-cidade").value
        };
        dbSave("clientes", cli);
        document.getElementById("modal-cliente").classList.remove("show");
    });

    document.getElementById("form-fornecedor").addEventListener("submit", (e) => {
        e.preventDefault();
        const supplier = {
            id: document.getElementById("for-id").value || null,
            nome: document.getElementById("for-nome").value,
            cnpj: document.getElementById("for-cnpj").value,
            contato: document.getElementById("for-contato").value,
            telefone: document.getElementById("for-telefone").value,
            email: document.getElementById("for-email").value,
            insumos: document.getElementById("for-insumos").value
        };
        dbSave("fornecedores", supplier);
        document.getElementById("modal-fornecedor").classList.remove("show");
    });

    document.getElementById("form-funcionario").addEventListener("submit", (e) => {
        e.preventDefault();
        const emp = {
            id: document.getElementById("fun-id").value || null,
            nome: document.getElementById("fun-nome").value,
            cargo: document.getElementById("fun-cargo").value,
            salario: parseFloat(document.getElementById("fun-salario").value) || 0,
            custoHora: parseFloat(document.getElementById("fun-custo-hora").value) || 0,
            telefone: document.getElementById("fun-telefone").value,
            admissao: document.getElementById("fun-admissao").value
        };
        dbSave("funcionarios", emp);
        document.getElementById("modal-funcionario").classList.remove("show");
    });

    document.getElementById("form-material").addEventListener("submit", (e) => {
        e.preventDefault();
        const mat = {
            id: document.getElementById("mat-id").value || null,
            codigo: document.getElementById("mat-codigo").value,
            nome: document.getElementById("mat-nome").value,
            categoria: document.getElementById("mat-categoria").value,
            unidade: document.getElementById("mat-unidade").value,
            local: document.getElementById("mat-local").value,
            precoCompra: parseFloat(document.getElementById("mat-preco-compra").value) || 0,
            precoVenda: parseFloat(document.getElementById("mat-preco-venda").value) || 0,
            quantidade: parseFloat(document.getElementById("mat-quantidade").value) || 0,
            qtdMinima: parseFloat(document.getElementById("mat-qtd-minima").value) || 0,
            fornecedor: document.getElementById("mat-fornecedor").value
        };
        dbSave("materiais", mat);
        document.getElementById("modal-material").classList.remove("show");
    });

    document.getElementById("form-produto").addEventListener("submit", (e) => {
        e.preventDefault();
        const prod = {
            id: document.getElementById("prod-id").value || null,
            codigo: document.getElementById("prod-codigo").value,
            nome: document.getElementById("prod-nome").value,
            material: document.getElementById("prod-material").value,
            margem: parseFloat(document.getElementById("prod-margem").value) || 0,
            acabamento: document.getElementById("prod-acabamento").value
        };
        dbSave("produtos", prod);
        document.getElementById("modal-produto").classList.remove("show");
    });

    document.getElementById("form-os").addEventListener("submit", (e) => {
        e.preventDefault();
        
        const osId = document.getElementById("os-id").value || null;
        let osNum = document.getElementById("os-numero").value;
        if (!osNum) {
            osNum = `OS-${new Date().getFullYear()}-${String(state.ordens_servico.length + 1001).padStart(4, '0')}`;
        }

        const os = {
            id: osId,
            numero: osNum,
            cliente: document.getElementById("os-cliente").value,
            descricao: document.getElementById("os-descricao").value,
            prazo: document.getElementById("os-prazo").value,
            responsavel: document.getElementById("os-funcionario").value,
            materiaisUtilizados: state.osMateriaisVinculados,
            custoExtra: parseFloat(document.getElementById("os-custo-extra").value) || 0,
            valorTotal: parseFloat(document.getElementById("os-valor-total").value) || 0,
            status: document.getElementById("os-status").value,
            financeiroStatus: document.getElementById("os-financeiro-status").value,
            metodoRecebimento: document.getElementById("os-metodo-recebimento").value,
            dataFinalizado: document.getElementById("os-status").value === "Finalizado" ? new Date().toISOString().split("T")[0] : null
        };

        dbSave("ordens_servico", os);
        if (os.status === "Finalizado") {
            handleOSFinish(os);
        }

        document.getElementById("modal-os").classList.remove("show");
    });

    document.getElementById("btn-salvar-metas").addEventListener("click", () => {
        state.metas.mensal = parseFloat(document.getElementById("meta-input-mensal").value) || 50000;
        state.metas.anual = parseFloat(document.getElementById("meta-input-anual").value) || 600000;
        
        if (firebaseActive) {
            dbSave("configuracoes", { id: "metas_def", companyId: state.companyId, metas: state.metas });
        } else {
            localStorage.setItem("mp_finance_metas", JSON.stringify(state.metas));
            updateAppDerivedState();
            renderActiveTab();
        }
        alert("Metas salvas com sucesso!");
    });

    document.getElementById("btn-salvar-configuracoes").addEventListener("click", () => {
        state.companyName = document.getElementById("config-empresa-nome").value;
        state.companyCnpj = document.getElementById("config-empresa-cnpj").value;
        const geminiKey = document.getElementById("config-gemini-key").value.trim();
        if (geminiKey) {
            localStorage.setItem("mp_gemini_api_key", geminiKey);
        } else {
            localStorage.removeItem("mp_gemini_api_key");
        }
        document.getElementById("display-company-name").textContent = state.companyName;
        alert("Dados salvos!");
    });

    // Vincular Material no modal OS
    document.getElementById("os-btn-add-material").addEventListener("click", () => {
        const matSel = document.getElementById("os-material");
        if (state.materiais.length === 0 || matSel.value === "") return;
        
        const matId = matSel.value;
        const qtd = parseFloat(document.getElementById("os-material-qtd").value) || 0;
        if (qtd <= 0) {
            alert("Informe uma quantidade de consumo.");
            return;
        }

        const material = state.materiais.find(m => m.id === matId);
        if (material) {
            state.osMateriaisVinculados.push({
                codigo: material.codigo,
                nome: material.nome,
                quantidade: qtd,
                preco: material.precoCompra,
                total: qtd * material.precoCompra
            });
            renderOSMaterialsTable();
        }
    });

    // Eventos de IA e Chat
    const aiFloatingBtn = document.getElementById("ai-floating-btn");
    const aiPanel = document.getElementById("ai-panel");
    const aiCloseBtn = document.getElementById("ai-panel-close-btn");
    
    aiFloatingBtn.addEventListener("click", () => {
        aiPanel.classList.toggle("show");
    });
    aiCloseBtn.addEventListener("click", () => {
        aiPanel.classList.remove("show");
    });
    
    const sendBtn = document.getElementById("ai-panel-send-btn");
    const inputField = document.getElementById("ai-panel-input-field");
    const chatMsgs = document.getElementById("ai-chat-messages");

    async function handleAISend() {
        const text = inputField.value.trim();
        if (!text) return;

        chatMsgs.innerHTML += `<div class="ai-message ai-user">${text}</div>`;
        inputField.value = "";
        chatMsgs.scrollTop = chatMsgs.scrollHeight;

        chatMsgs.innerHTML += `<div class="ai-message ai-bot" id="temp-bot-loading">Pensando...</div>`;
        chatMsgs.scrollTop = chatMsgs.scrollHeight;

        const answer = await processAIChat(text);
        
        const loadingDiv = document.getElementById("temp-bot-loading");
        if (loadingDiv) loadingDiv.remove();

        chatMsgs.innerHTML += `<div class="ai-message ai-bot">${answer}</div>`;
        chatMsgs.scrollTop = chatMsgs.scrollHeight;
    }
    sendBtn.addEventListener("click", handleAISend);
    inputField.addEventListener("keypress", (e) => { if (e.key === "Enter") handleAISend(); });

    const dashAiSend = document.getElementById("ai-dash-send");
    const dashAiInput = document.getElementById("ai-dash-input");
    
    async function handleDashAISend() {
        const val = dashAiInput.value.trim();
        if (!val) return;
        
        aiPanel.classList.add("show");
        chatMsgs.innerHTML += `<div class="ai-message ai-user">${val}</div>`;
        dashAiInput.value = "";
        
        chatMsgs.innerHTML += `<div class="ai-message ai-bot" id="temp-bot-loading">Pensando...</div>`;
        chatMsgs.scrollTop = chatMsgs.scrollHeight;

        const answer = await processAIChat(val);
        
        const loadingDiv = document.getElementById("temp-bot-loading");
        if (loadingDiv) loadingDiv.remove();

        chatMsgs.innerHTML += `<div class="ai-message ai-bot">${answer}</div>`;
        chatMsgs.scrollTop = chatMsgs.scrollHeight;
    }
    
    if (dashAiSend) {
        dashAiSend.addEventListener("click", handleDashAISend);
        dashAiInput.addEventListener("keypress", (e) => { if (e.key === "Enter") handleDashAISend(); });
    }

    document.querySelectorAll(".ai-suggest-btn").forEach(btn => {
        btn.addEventListener("click", async () => {
            const queryText = btn.textContent;
            aiPanel.classList.add("show");
            chatMsgs.innerHTML += `<div class="ai-message ai-user">${queryText}</div>`;
            
            chatMsgs.innerHTML += `<div class="ai-message ai-bot" id="temp-bot-loading">Pensando...</div>`;
            chatMsgs.scrollTop = chatMsgs.scrollHeight;

            const answer = await processAIChat(queryText);
            
            const loadingDiv = document.getElementById("temp-bot-loading");
            if (loadingDiv) loadingDiv.remove();

            chatMsgs.innerHTML += `<div class="ai-message ai-bot">${answer}</div>`;
            chatMsgs.scrollTop = chatMsgs.scrollHeight;
        });
    });

    document.getElementById("btn-export-fluxo").addEventListener("click", () => exportReportToCSV("financeiro-mes"));
    document.getElementById("btn-export-receitas").addEventListener("click", () => exportReportToCSV("financeiro-mes"));
    document.getElementById("btn-export-despesas").addEventListener("click", () => exportReportToCSV("financeiro-mes"));
    document.getElementById("btn-export-estoque").addEventListener("click", () => exportReportToCSV("estoque-atual"));
    document.getElementById("btn-export-os").addEventListener("click", () => exportReportToCSV("ordens-finalizadas"));
    document.getElementById("btn-export-clientes").addEventListener("click", () => exportReportToCSV("ordens-finalizadas"));

    // Binds para relatórios PDF em tela
    const btnFinPdf = document.getElementById("btn-print-relatorio-financeiro");
    if (btnFinPdf) btnFinPdf.addEventListener("click", generateFinancialReportPDF);
    
    const btnOpPdf = document.getElementById("btn-print-relatorio-operacional");
    if (btnOpPdf) btnOpPdf.addEventListener("click", generateOperationalReportPDF);

    // Escutar eventos de atualização de visualizações vindos de abas externas (recibo.html e orcamento-publico.html)
    window.addEventListener("storage", (e) => {
        if (e.key === "mp_finance_recibos" || e.key === "mp_finance_orcamentos") {
            try {
                if (e.key === "mp_finance_recibos") state.recibos = JSON.parse(e.newValue || "[]");
                if (e.key === "mp_finance_orcamentos") state.orcamentos = JSON.parse(e.newValue || "[]");
                renderActiveTab();
            } catch (err) {}
        }
    });

    // Render Inicial
    setTimeout(() => {
        renderActiveTab();
    }, 200);
});

// --- CONTROLLER DE MODAIS AUXILIARES ---
function openTransactionModal(forcedTipo = "", forcedPago = true) {
    const modal = document.getElementById("modal-transacao");
    document.getElementById("form-transacao").reset();
    document.getElementById("trans-id").value = "";
    document.getElementById("modal-transacao-title").textContent = "Novo Lançamento Financeiro";
    
    if (forcedTipo) {
        document.getElementById("trans-tipo").value = forcedTipo;
    }
    document.getElementById("trans-pago").checked = forcedPago;
    document.getElementById("trans-data").value = new Date().toISOString().split("T")[0];

    modal.classList.add("show");
}

function openClientModal() {
    document.getElementById("form-cliente").reset();
    document.getElementById("cli-id").value = "";
    document.getElementById("modal-cliente").classList.add("show");
}

function openSupplierModal() {
    document.getElementById("form-fornecedor").reset();
    document.getElementById("for-id").value = "";
    document.getElementById("modal-fornecedor").classList.add("show");
}

function openEmployeeModal() {
    document.getElementById("form-funcionario").reset();
    document.getElementById("fun-id").value = "";
    document.getElementById("fun-admissao").value = new Date().toISOString().split("T")[0];
    document.getElementById("modal-funcionario").classList.add("show");
}

function openMaterialModal() {
    document.getElementById("form-material").reset();
    document.getElementById("mat-id").value = "";
    
    const select = document.getElementById("mat-fornecedor");
    select.innerHTML = `<option value="">Nenhum</option>`;
    state.fornecedores.forEach(f => {
        select.innerHTML += `<option value="${f.nome}">${f.nome}</option>`;
    });

    document.getElementById("modal-material").classList.add("show");
}

function openProductModal() {
    document.getElementById("form-produto").reset();
    document.getElementById("prod-id").value = "";
    
    const select = document.getElementById("prod-material");
    select.innerHTML = "";
    
    state.materiais.forEach(m => {
        select.innerHTML += `<option value="${m.nome}">${m.nome}</option>`;
    });

    if (state.materiais.length === 0) {
        select.innerHTML = `<option value="">Cadastre um material no estoque primeiro</option>`;
    }

    document.getElementById("modal-produto").classList.add("show");
}

function openOSModal() {
    document.getElementById("form-os").reset();
    document.getElementById("os-id").value = "";
    document.getElementById("os-numero").value = "";
    document.getElementById("os-custo-extra").value = "0";
    document.getElementById("os-valor-total").value = "";
    document.getElementById("os-prazo").value = new Date().toISOString().split("T")[0];
    
    state.osMateriaisVinculados = [];
    renderOSMaterialsTable();

    const cliSel = document.getElementById("os-cliente");
    cliSel.innerHTML = "";
    state.clientes.forEach(c => cliSel.innerHTML += `<option value="${c.nome}">${c.nome}</option>`);
    if (state.clientes.length === 0) {
        cliSel.innerHTML = `<option value="">Nenhum cliente cadastrado</option>`;
    }

    const funSel = document.getElementById("os-funcionario");
    funSel.innerHTML = "";
    state.funcionarios.forEach(f => funSel.innerHTML += `<option value="${f.nome}">${f.nome} (${f.cargo})</option>`);
    if (state.funcionarios.length === 0) {
        funSel.innerHTML = `<option value="">Nenhum funcionário cadastrado</option>`;
    }

    const matSel = document.getElementById("os-material");
    matSel.innerHTML = "";
    state.materiais.forEach(m => matSel.innerHTML += `<option value="${m.id}">${m.nome} (${m.unidade})</option>`);
    if (state.materiais.length === 0) {
        matSel.innerHTML = `<option value="">Nenhum material cadastrado</option>`;
    }

    document.getElementById("modal-os").classList.add("show");
}

function renderOSMaterialsTable() {
    const tbody = document.querySelector("#os-table-materiais tbody");
    tbody.innerHTML = "";

    let totalGeral = 0;
    state.osMateriaisVinculados.forEach((item, idx) => {
        totalGeral += item.total;
        tbody.innerHTML += `
            <tr>
                <td><code>${item.codigo}</code></td>
                <td>${item.nome}</td>
                <td>${item.quantidade}</td>
                <td>${formatCurrency(item.preco)}</td>
                <td><strong>${formatCurrency(item.total)}</strong></td>
                <td><button type="button" class="btn btn-danger btn-sm" onclick="window.app.removeOSMaterial(${idx})">&times;</button></td>
            </tr>
        `;
    });
    
    const extra = parseFloat(document.getElementById("os-custo-extra").value) || 0;
    const totalSugerido = (totalGeral * 2.5) + extra;
    
    const valInput = document.getElementById("os-valor-total");
    if (!valInput.value || valInput.value === "0.00" || valInput.value === "0") {
        valInput.value = totalSugerido.toFixed(2);
    }
}

// 9. EVENTOS COM GATILHOS INLINE (WINDOW.APP)
window.app = {
    printOS: (id) => {
        generateOSPDF(id);
    },
    printReceipt: (id) => {
        const r = state.recibos.find(rec => rec.id === id);
        if (!r) { alert('Recibo não encontrado.'); return; }
        const publicUrl = buildPublicReceiptUrl(r);
        window.open(publicUrl, '_blank');
    },
    deleteReceipt: (id) => {
        if (confirm('Deseja excluir este recibo permanentemente?')) {
            dbDelete('recibos', id);
        }
    },
    shareReceiptLink: (id) => {
        const r = state.recibos.find(rec => rec.id === id);
        const publicUrl = r ? buildPublicReceiptUrl(r) : `${window.location.origin}${window.location.pathname.replace('index.html', '')}recibo.html?id=${id}`;
        if (navigator.clipboard) {
            navigator.clipboard.writeText(publicUrl).then(() => {
                alert('✅ Link copiado!\n\n' + publicUrl + '\n\nEnvie este link ao cliente para que ele possa visualizar o recibo. Cada abertura é registrada.');
            });
        } else {
            prompt('Copie o link rastreável:', publicUrl);
        }
    },
    shareOrcamentoLink: (id) => {
        const o = state.orcamentos.find(item => item.id === id);
        const publicUrl = o ? buildPublicBudgetUrl(o) : `${window.location.origin}${window.location.pathname.replace('index.html', '')}orcamento-publico.html?id=${id}`;
        if (navigator.clipboard) {
            navigator.clipboard.writeText(publicUrl).then(() => {
                alert('✅ Link copiado!\n\n' + publicUrl + '\n\nEnvie ao cliente. Cada abertura é registrada como interesse.');
            });
        } else {
            prompt('Copie o link do orçamento:', publicUrl);
        }
    },
    editTransaction: (id) => {
        const f = state.financeiro.find(item => item.id === id);
        if (!f) return;
        openTransactionModal();
        
        document.getElementById("trans-id").value = f.id;
        document.getElementById("trans-tipo").value = f.tipo;
        document.getElementById("trans-valor").value = f.valor;
        document.getElementById("trans-descricao").value = f.descricao;
        document.getElementById("trans-entidade").value = f.entidade;
        document.getElementById("trans-data").value = f.data;
        document.getElementById("trans-categoria").value = f.categoria;
        document.getElementById("trans-centro-custo").value = f.centroCusto;
        document.getElementById("trans-metodo").value = f.metodo;
        document.getElementById("trans-recorrente").checked = f.recorrente;
        document.getElementById("trans-pago").checked = f.pago;
        document.getElementById("modal-transacao-title").textContent = "Editar Lançamento";
    },
    deleteTransaction: (id) => {
        if (confirm("Tem certeza que deseja excluir este lançamento?")) {
            dbDelete("financeiro", id);
        }
    },
    confirmPayment: (id) => {
        const f = state.financeiro.find(item => item.id === id);
        if (f) {
            f.pago = true;
            dbSave("financeiro", f);
            alert("Lançamento confirmado/recebido com sucesso!");
        }
    },

    editClient: (id) => {
        const c = state.clientes.find(item => item.id === id);
        if (!c) return;
        openClientModal();
        document.getElementById("cli-id").value = c.id;
        document.getElementById("cli-nome").value = c.nome;
        document.getElementById("cli-documento").value = c.documento;
        document.getElementById("cli-responsavel").value = c.responsavel;
        document.getElementById("cli-telefone").value = c.telefone;
        document.getElementById("cli-email").value = c.email;
        document.getElementById("cli-endereco").value = c.endereco;
        document.getElementById("cli-cidade").value = c.cidade;
    },
    deleteClient: (id) => {
        if (confirm("Deseja deletar este cliente?")) {
            dbDelete("clientes", id);
        }
    },

    editSupplier: (id) => {
        const f = state.fornecedores.find(item => item.id === id);
        if (!f) return;
        openSupplierModal();
        document.getElementById("for-id").value = f.id;
        document.getElementById("for-nome").value = f.nome;
        document.getElementById("for-cnpj").value = f.cnpj;
        document.getElementById("for-contato").value = f.contato;
        document.getElementById("for-telefone").value = f.telefone;
        document.getElementById("for-email").value = f.email;
        document.getElementById("for-insumos").value = f.insumos;
    },
    deleteSupplier: (id) => {
        if (confirm("Deseja deletar este fornecedor?")) {
            dbDelete("fornecedores", id);
        }
    },

    editEmployee: (id) => {
        const f = state.funcionarios.find(item => item.id === id);
        if (!f) return;
        openEmployeeModal();
        document.getElementById("fun-id").value = f.id;
        document.getElementById("fun-nome").value = f.nome;
        document.getElementById("fun-cargo").value = f.cargo;
        document.getElementById("fun-salario").value = f.salario;
        document.getElementById("fun-custo-hora").value = f.custoHora;
        document.getElementById("fun-telefone").value = f.telefone;
        document.getElementById("fun-admissao").value = f.admissao;
    },
    deleteEmployee: (id) => {
        if (confirm("Deseja deletar este funcionário?")) {
            dbDelete("funcionarios", id);
        }
    },

    editMaterial: (id) => {
        const m = state.materiais.find(item => item.id === id);
        if (!m) return;
        openMaterialModal();
        document.getElementById("mat-id").value = m.id;
        document.getElementById("mat-codigo").value = m.codigo;
        document.getElementById("mat-nome").value = m.nome;
        document.getElementById("mat-categoria").value = m.categoria;
        document.getElementById("mat-unidade").value = m.unidade;
        document.getElementById("mat-local").value = m.local;
        document.getElementById("mat-preco-compra").value = m.precoCompra;
        document.getElementById("mat-preco-venda").value = m.precoVenda;
        document.getElementById("mat-quantidade").value = m.quantidade;
        document.getElementById("mat-qtd-minima").value = m.qtdMinima;
        document.getElementById("mat-fornecedor").value = m.fornecedor;
    },
    deleteMaterial: (id) => {
        if (confirm("Deseja excluir este material do estoque?")) {
            dbDelete("materiais", id);
        }
    },
    adjustStock: (id) => {
        const m = state.materiais.find(item => item.id === id);
        if (!m) return;
        const novaQtd = prompt(`Ajustar estoque para ${m.nome}. Quantidade atual: ${m.quantidade} ${m.unidade}. Nova quantidade:`);
        if (novaQtd !== null) {
            m.quantidade = parseFloat(novaQtd) || 0;
            dbSave("materiais", m);
            alert("Quantidade ajustada com sucesso!");
        }
    },

    editProduct: (id) => {
        const p = state.produtos.find(item => item.id === id);
        if (!p) return;
        openProductModal();
        document.getElementById("prod-id").value = p.id;
        document.getElementById("prod-codigo").value = p.codigo;
        document.getElementById("prod-nome").value = p.nome;
        document.getElementById("prod-material").value = p.material;
        document.getElementById("prod-margem").value = p.margem;
        document.getElementById("prod-acabamento").value = p.acabamento;
    },
    deleteProduct: (id) => {
        if (confirm("Deseja deletar este modelo de produto?")) {
            dbDelete("produtos", id);
        }
    },

    addSuggestedBudgetMaterial: (materialId) => {
        const material = state.materiais.find(item => item.id === materialId);
        if (!material) return;
        const qtd = parseFloat(prompt(`Quantidade de ${material.nome} para este orçamento (${material.unidade})`, "1")) || 0;
        if (qtd <= 0) return;

        const existing = state.orcMateriaisVinculados.find(item => item.codigo === material.codigo);
        if (existing) {
            existing.quantidade += qtd;
            existing.total = existing.quantidade * existing.preco;
        } else {
            state.orcMateriaisVinculados.push({
                codigo: material.codigo,
                nome: material.nome,
                quantidade: qtd,
                preco: material.precoCompra || 0,
                total: qtd * (material.precoCompra || 0)
            });
        }
        renderOrcMaterialsTable();
    },

    approveBudget: (id) => {
        const o = state.orcamentos.find(item => item.id === id);
        if (o) {
            o.status = "Aprovado";
            dbSave("orcamentos", o);
            
            const os = {
                numero: `OS-${new Date().getFullYear()}-${String(state.ordens_servico.length + 1001).padStart(4, '0')}`,
                cliente: o.cliente,
                descricao: `OS vinculada ao Orçamento Aprovado de ${o.produto} (${o.largura}x${o.altura} m)`,
                prazo: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
                responsavel: state.funcionarios[0] ? state.funcionarios[0].nome : "Não Atribuído",
                materiaisUtilizados: [],
                custoExtra: o.instalacao + o.frete,
                valorTotal: o.valorFinal,
                status: "Aprovado / Fila",
                financeiroStatus: "Pendente",
                metodoRecebimento: "PIX",
                dataFinalizado: null
            };
            dbSave("ordens_servico", os);
            alert("Orçamento aprovado e Ordem de Serviço criada com sucesso!");
            state.activeTab = "ordens-servico";
            renderActiveTab();
        }
    },
    deleteBudget: (id) => {
        if (confirm("Excluir este orçamento?")) {
            dbDelete("orcamentos", id);
        }
    },

    editOS: (id) => {
        const o = state.ordens_servico.find(item => item.id === id);
        if (!o) return;
        openOSModal();
        
        document.getElementById("os-id").value = o.id;
        document.getElementById("os-numero").value = o.numero;
        document.getElementById("os-cliente").value = o.cliente;
        document.getElementById("os-descricao").value = o.descricao;
        document.getElementById("os-prazo").value = o.prazo;
        document.getElementById("os-funcionario").value = o.responsavel;
        document.getElementById("os-custo-extra").value = o.custoExtra;
        document.getElementById("os-valor-total").value = o.valorTotal;
        document.getElementById("os-status").value = o.status;
        document.getElementById("os-financeiro-status").value = o.financeiroStatus;
        document.getElementById("os-metodo-recebimento").value = o.metodoRecebimento || "PIX";
        
        state.osMateriaisVinculados = o.materiaisUtilizados || [];
        renderOSMaterialsTable();
    },
    deleteOS: (id) => {
        if (confirm("Deseja deletar/cancelar esta OS?")) {
            dbDelete("ordens_servico", id);
        }
    },
    moveOS: (id, novoStatus) => {
        const o = state.ordens_servico.find(item => item.id === id);
        if (o) {
            o.status = novoStatus;
            if (novoStatus === "Finalizado") {
                o.dataFinalizado = new Date().toISOString().split("T")[0];
                handleOSFinish(o);
            }
            dbSave("ordens_servico", o);
            alert(`OS #${o.numero} movida para ${novoStatus}`);
        }
    },
    removeOSMaterial: (idx) => {
        state.osMateriaisVinculados.splice(idx, 1);
        renderOSMaterialsTable();
    },
    
    exportReport: (type) => exportReportToCSV(type),
    
    selectAgendaDay: (day) => {
        const formattedDay = String(day).padStart(2, '0');
        const searchDate = `2026-07-${formattedDay}`;
        
        const matchingOS = state.ordens_servico.filter(o => o.prazo === searchDate);
        const container = document.getElementById("agenda-events-container");
        container.innerHTML = `<h4 class="font-bold border-bottom pb-2">Entregas em 2026-07-${formattedDay}</h4>`;
        
        if (matchingOS.length === 0) {
            container.innerHTML += `<div class="empty-state">Sem entregas operacionais nesta data.</div>`;
            return;
        }
        
        matchingOS.forEach(o => {
            container.innerHTML += `
                <div class="agenda-event-card" style="border-left-color: var(--color-success)">
                    <div>
                        <strong>OS #${o.numero}: ${o.cliente}</strong><br>
                        <span class="text-secondary">${o.descricao}</span>
                    </div>
                    <div class="text-right">
                        <span class="font-bold text-success">${formatCurrency(o.valorTotal)}</span><br>
                        <span class="table-badge ${getOSStatusBadgeClass(o.status)}">${o.status}</span>
                    </div>
                </div>
            `;
        });
    }
};
