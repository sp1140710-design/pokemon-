// 全域變數
let globalZhDict = {};
let playerDeck = [];
let playerCard = null;
let opponentCard = null;

// DOM 元素
const statusText = document.getElementById('status-text');
const btnDraw = document.getElementById('btn-draw');
const phaseSelection = document.getElementById('phase-selection');
const phaseBattle = document.getElementById('phase-battle');
const carousel = document.getElementById('carousel');
const playerCardContainer = document.getElementById('player-card-container');
const opponentCardContainer = document.getElementById('opponent-card-container');
const battleLog = document.getElementById('battle-log');
const btnStartBattle = document.getElementById('btn-start-battle');
const btnRestart = document.getElementById('btn-restart');

// ==========================================
// 1. 初始化與 GraphQL 預載入
// ==========================================
window.onload = () => initGame();

async function initGame() {
    try {
        // 使用 GraphQL 一次性取得全國圖鑑中文名稱 (language_id: 4 為繁中, 12 為簡中)
        const query = `
            query {
                pokemon_v2_pokemonspeciesname(where: {language_id: {_in: [4, 12]}}) {
                    pokemon_species_id
                    name
                    language_id
                }
            }
        `;
        
        const response = await fetch('https://beta.pokeapi.co/graphql/v1beta', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query })
        });

        const data = await response.json();
        const names = data.data.pokemon_v2_pokemonspeciesname;

        // 整理進 Dict (優先使用 4 繁中，如果沒有才用 12 簡中)
        names.forEach(entry => {
            const id = entry.pokemon_species_id;
            if (!globalZhDict[id] || entry.language_id === 4) {
                globalZhDict[id] = entry.name;
            }
        });

        statusText.innerText = "圖鑑載入完成！";
        statusText.classList.remove('animate-pulse');
        btnDraw.classList.remove('hidden');
        btnDraw.disabled = false;

    } catch (error) {
        statusText.innerText = "圖鑑載入失敗，請重整頁面。";
        console.error(error);
    }
}

// ==========================================
// 2. 抽卡邏輯 (不重複屬性)
// ==========================================
btnDraw.addEventListener('click', async () => {
    btnDraw.disabled = true;
    btnDraw.innerText = "抽取中...";
    statusText.classList.add('hidden');
    
    playerDeck = [];
    const usedTypes = new Set();
    
    while (playerDeck.length < 5) {
        const randomId = Math.floor(Math.random() * 1025) + 1;
        try {
            const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${randomId}`);
            const pokeData = await res.json();
            
            // 檢查主屬性是否重複
            const mainType = pokeData.types[0].type.name;
            if (!usedTypes.has(mainType)) {
                usedTypes.add(mainType);
                
                // 整理我們需要的戰鬥數值
                const stats = {};
                pokeData.stats.forEach(s => stats[s.stat.name] = s.base_stat);
                
                playerDeck.push({
                    id: pokeData.id,
                    enName: pokeData.name,
                    zhName: globalZhDict[pokeData.id] || pokeData.name,
                    img: pokeData.sprites.other['official-artwork'].front_default || pokeData.sprites.front_default,
                    type: mainType,
                    hp: stats.hp * 3,      // HP * 3
                    maxHp: stats.hp * 3,
                    attack: stats.attack   // 攻擊力 = API attack
                });
            }
        } catch (e) {
            console.error("Fetch 卡片失敗", e);
        }
    }

    renderCarousel();
});

// ==========================================
// 3. 3D 旋轉選卡畫面與觸控邏輯
// ==========================================
let currentRotation = 0;
let isDragging = false;
let startX = 0;
const theta = 360 / 5; // 5 張卡片，每張間隔 72 度
const radius = Math.round((240 / 2) / Math.tan(Math.PI / 5)); // 計算 translateZ 距離

function renderCarousel() {
    phaseSelection.classList.remove('hidden');
    carousel.innerHTML = '';
    currentRotation = 0;
    carousel.style.transform = `translateZ(${-radius}px) rotateY(${currentRotation}deg)`;

    playerDeck.forEach((card, index) => {
        const cell = document.createElement('div');
        cell.className = 'carousel__cell bg-slate-100 rounded-xl shadow-2xl p-4 flex flex-col items-center border-4 border-slate-300';
        // 依照索引設定每張卡的 3D 角度
        const angle = theta * index;
        cell.style.transform = `rotateY(${angle}deg) translateZ(${radius}px)`;
        
        cell.innerHTML = `
            <div class="text-xs text-slate-500 font-mono mb-1">#${card.id.toString().padStart(4, '0')}</div>
            <img src="${card.img}" class="w-32 h-32 object-contain drop-shadow-md mb-2 pointer-events-none" />
            <h2 class="text-xl font-black text-slate-800">${card.zhName}</h2>
            <p class="text-sm text-slate-500 capitalize mb-2">${card.enName}</p>
            <span class="px-3 py-1 bg-slate-800 text-white rounded-full text-xs font-bold mb-4 uppercase">${card.type}</span>
            
            <div class="w-full flex justify-between px-2 text-sm font-bold text-slate-700 mb-4">
                <span>HP: ${card.hp}</span>
                <span>ATK: ${card.attack}</span>
            </div>
            
            <button onclick="selectPlayerCard(${index})" class="mt-auto bg-blue-500 hover:bg-blue-600 text-white w-full py-2 rounded font-bold transition z-50">
                選擇出戰
            </button>
        `;
        carousel.appendChild(cell);
    });

    initDragEvents();
}

// 跨裝置拖曳監聽
function initDragEvents() {
    const startDrag = (e) => {
        isDragging = true;
        startX = e.type.includes('mouse') ? e.pageX : e.touches[0].pageX;
        carousel.style.transition = 'none'; // 拖曳時取消延遲
    };

    const drag = (e) => {
        if (!isDragging) return;
        const x = e.type.includes('mouse') ? e.pageX : e.touches[0].pageX;
        const deltaX = x - startX;
        // 阻力係數，數字越小轉越慢
        currentRotation += deltaX * 0.3; 
        carousel.style.transform = `translateZ(${-radius}px) rotateY(${currentRotation}deg)`;
        startX = x;
    };

    const endDrag = () => {
        isDragging = false;
        // 這裡可以加入自動吸附邏輯，目前保持自由旋轉
    };

    // 電腦滑鼠
    phaseSelection.addEventListener('mousedown', startDrag);
    window.addEventListener('mousemove', drag);
    window.addEventListener('mouseup', endDrag);
    // 手機觸控
    phaseSelection.addEventListener('touchstart', startDrag);
    window.addEventListener('touchmove', drag);
    window.addEventListener('touchend', endDrag);
}

// ==========================================
// 4. 第二階段：對戰準備
// ==========================================
window.selectPlayerCard = async (index) => {
    playerCard = { ...playerDeck[index] }; // 深拷貝以防數值污染
    phaseSelection.classList.add('hidden');
    phaseBattle.classList.remove('hidden');
    btnDraw.classList.add('hidden');
    
    // 渲染玩家卡牌到桌面
    renderCardDOM(playerCardContainer, playerCard);
    logMsg(`你派出了 **${playerCard.zhName}**！`, 'text-blue-300');

    // 幫對手抽一張卡
    logMsg(`對手正在選擇寶可夢...`, 'text-slate-400');
    try {
        const randomId = Math.floor(Math.random() * 1025) + 1;
        const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${randomId}`);
        const pokeData = await res.json();
        
        const stats = {};
        pokeData.stats.forEach(s => stats[s.stat.name] = s.base_stat);
        
        opponentCard = {
            id: pokeData.id,
            enName: pokeData.name,
            zhName: globalZhDict[pokeData.id] || pokeData.name,
            img: pokeData.sprites.other['official-artwork'].front_default || pokeData.sprites.front_default,
            type: pokeData.types[0].type.name,
            hp: stats.hp * 3,
            maxHp: stats.hp * 3,
            attack: stats.attack
        };

        renderCardDOM(opponentCardContainer, opponentCard);
        logMsg(`對手派出了 **${opponentCard.zhName}**！`, 'text-red-300');
        btnStartBattle.classList.remove('hidden');

    } catch (e) {
        logMsg(`連線錯誤，請重新載入。`, 'text-red-500');
    }
};

function renderCardDOM(container, card) {
    container.innerHTML = `
        <div class="bg-slate-100 rounded-xl shadow-lg p-4 flex flex-col items-center w-full relative">
            <img src="${card.img}" class="w-32 h-32 object-contain drop-shadow-md mb-2" />
            <h2 class="text-xl font-black text-slate-800">${card.zhName}</h2>
            <div class="w-full mt-2">
                <div class="flex justify-between text-xs font-bold text-slate-600 mb-1">
                    <span>HP</span>
                    <span id="hp-text-${card.id}">${card.hp} / ${card.maxHp}</span>
                </div>
                <div class="w-full bg-slate-300 rounded-full h-2.5">
                    <div id="hp-bar-${card.id}" class="bg-green-500 h-2.5 rounded-full transition-all duration-300" style="width: 100%"></div>
                </div>
                <div class="mt-2 text-sm font-bold text-red-600 text-center">ATK: ${card.attack}</div>
            </div>
        </div>
    `;
}

// ==========================================
// 5. 回合制戰鬥邏輯與文字紀錄
// ==========================================
const sleep = ms => new Promise(r => setTimeout(r, ms));

function logMsg(text, colorClass = 'text-white') {
    const p = document.createElement('div');
    p.className = colorClass;
    p.innerHTML = text;
    battleLog.appendChild(p);
    battleLog.scrollTop = battleLog.scrollHeight; // 自動捲動到底部
}

function updateHpBar(card) {
    const percent = Math.max(0, (card.hp / card.maxHp) * 100);
    const bar = document.getElementById(`hp-bar-${card.id}`);
    const text = document.getElementById(`hp-text-${card.id}`);
    
    if (bar && text) {
        bar.style.width = `${percent}%`;
        text.innerText = `${Math.max(0, card.hp)} / ${card.maxHp}`;
        // 血量變色機制
        if (percent < 25) bar.className = "bg-red-500 h-2.5 rounded-full transition-all duration-300";
        else if (percent < 50) bar.className = "bg-yellow-400 h-2.5 rounded-full transition-all duration-300";
    }
}

btnStartBattle.addEventListener('click', async () => {
    btnStartBattle.classList.add('hidden');
    logMsg(`--- 戰鬥開始 ---`, 'text-yellow-400 font-bold mt-4');
    
    let turn = 1;

    // 戰鬥 while 迴圈
    while (playerCard.hp > 0 && opponentCard.hp > 0) {
        await sleep(800); // 製造停頓感
        logMsg(`【第 ${turn} 回合】`, 'text-slate-500 mt-2');
        await sleep(600);

        // 玩家攻擊 (加入 0.8 ~ 1.2 的傷害浮動)
        let dmgToOpponent = Math.floor(playerCard.attack * (0.8 + Math.random() * 0.4));
        opponentCard.hp -= dmgToOpponent;
        logMsg(`**${playerCard.zhName}** 攻擊！對 **${opponentCard.zhName}** 造成了 ${dmgToOpponent} 點傷害。`, 'text-blue-200');
        updateHpBar(opponentCard);

        if (opponentCard.hp <= 0) break;

        await sleep(800);

        // 對手攻擊
        let dmgToPlayer = Math.floor(opponentCard.attack * (0.8 + Math.random() * 0.4));
        playerCard.hp -= dmgToPlayer;
        logMsg(`**${opponentCard.zhName}** 反擊！對 **${playerCard.zhName}** 造成了 ${dmgToPlayer} 點傷害。`, 'text-red-200');
        updateHpBar(playerCard);

        turn++;
    }

    await sleep(800);
    logMsg(`--- 戰鬥結束 ---`, 'text-yellow-400 font-bold mt-4');
    
    if (playerCard.hp > 0) {
        logMsg(`🎉 恭喜！你的 **${playerCard.zhName}** 獲得了勝利！`, 'text-green-400 font-black text-lg');
    } else {
        logMsg(`💀 挑戰失敗... **${playerCard.zhName}** 倒下了。`, 'text-red-500 font-black text-lg');
    }

    // 解鎖重新抽卡按鈕
    btnRestart.classList.remove('hidden');
});

// 重新開始遊戲
btnRestart.addEventListener('click', () => {
    // 重設 UI 狀態
    btnRestart.classList.add('hidden');
    phaseBattle.classList.add('hidden');
    battleLog.innerHTML = '<div>戰鬥準備就緒...</div>';
    
    // 開放抽卡按鈕
    btnDraw.classList.remove('hidden');
    btnDraw.disabled = false;
    btnDraw.innerText = "抽取 5 張卡牌";
    statusText.innerText = "請再次抽取卡牌";
    statusText.classList.remove('hidden');
});