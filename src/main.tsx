import { GoogleGenAI, Type } from "@google/genai";
import Tesseract from 'tesseract.js';

// Initialize Gemini
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

/* ══ SERVICE WORKER ══ */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});

/* ══ INSTALL PWA ══ */
let deferredPrompt: any = null;
window.addEventListener('beforeinstallprompt', (e: any) => {
    e.preventDefault(); deferredPrompt = e;
    document.getElementById('installBanner')?.classList.add('show');
});
document.getElementById('installBtn')!.onclick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') showToast('🎉 تم تثبيت عمار الطيار!');
    deferredPrompt = null;
    document.getElementById('installBanner')?.classList.remove('show');
};
window.addEventListener('appinstalled', () => document.getElementById('installBanner')?.classList.remove('show'));

/* ══ SPLASH ══ */
window.addEventListener('load', () => {
    setTimeout(() => {
        const s = document.getElementById('splash');
        if (s) {
            s.classList.add('hide');
            setTimeout(() => s.remove(), 700);
        }
    }, 2200);
});

/* ══ DARK MODE ══ */
function toggleDark() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'light' : 'dark');
    localStorage.setItem('at_theme', dark ? 'light' : 'dark');
    document.getElementById('themeIco')?.setAttribute('data-lucide', dark ? 'moon' : 'sun');
    // @ts-ignore
    if (window.lucide) window.lucide.createIcons();
}
(function initTheme() {
    const t = localStorage.getItem('at_theme') || 'light';
    document.documentElement.setAttribute('data-theme', t);
    if (t === 'dark') setTimeout(() => {
        document.getElementById('themeIco')?.setAttribute('data-lucide', 'sun');
        // @ts-ignore
        if (window.lucide) window.lucide.createIcons();
    }, 400);
})();

/* ══ OFFLINE ══ */
function checkOnline() { document.getElementById('offlineBadge')?.classList.toggle('show', !navigator.onLine); }
window.addEventListener('online', checkOnline); window.addEventListener('offline', checkOnline); checkOnline();

/* ══ DATE ══ */
(function() {
    const d = new Date();
    const days = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
    const lbl = `${days[d.getDay()]} ${d.getDate()}/${d.getMonth()+1}/${d.getFullYear()}`;
    const dateLabel = document.getElementById('dateLabel');
    if (dateLabel) dateLabel.innerText = lbl;
    const fLbl = document.getElementById('financeDateLbl');
    if (fLbl) fLbl.innerText = lbl;
})();

/* ══ DATA ══ */
let orders: any[] = JSON.parse(
    localStorage.getItem('طيار_داتا_v3') ||
    localStorage.getItem('طيار_داتا_v2') ||
    localStorage.getItem('طيار_داتا_v1') ||
    localStorage.getItem('mandub_pro_v3') || '[]'
);
let currentTab      = 'في الطريق';
let currentStatusId: string | null = null;
let sortMode        = 'time';
let reportTxt       = '';
let profitRate      = parseFloat(localStorage.getItem('at_profit_rate') || '25');

function saveData() {
    localStorage.setItem('طيار_داتا_v3', JSON.stringify(orders));
    localStorage.setItem('طيار_داتا_v2', JSON.stringify(orders));
}

/* ══ FINANCE SYSTEM ══ */
function calcFinance() {
    const delivered = orders.filter(o => o.section === 'تم التوصيل');
    const total     = delivered.reduce((s, o) => s + (+o.cod || 0), 0);
    const profit    = delivered.length * profitRate;
    const company   = total - profit;
    const pending   = orders.filter(o => o.section !== 'تم التوصيل').reduce((s, o) => s + (+o.cod || 0), 0);
    return { delivered, total, profit, company, pending, count: delivered.length };
}

function openFinanceModal() {
    const f = calcFinance();

    document.getElementById('fCount')!.innerText        = `${f.count} أوردر`;
    document.getElementById('fTotal')!.innerText        = `${f.total.toLocaleString()} ج`;
    document.getElementById('fProfit')!.innerText       = `${f.profit.toLocaleString()} ج`;
    document.getElementById('fProfitDesc')!.innerText   = `${profitRate} ج × ${f.count} أوردر`;
    document.getElementById('fCompany')!.innerText      = f.company.toLocaleString();
    document.getElementById('fCompanyDesc')!.innerText  = `${f.total.toLocaleString()} - ${f.profit.toLocaleString()} = ${f.company.toLocaleString()} ج`;
    document.getElementById('fPending')!.innerText      = `${f.pending.toLocaleString()} ج`;
    (document.getElementById('profitInput') as HTMLInputElement).value = profitRate.toString();
    document.getElementById('financeDateLbl')!.innerText = document.getElementById('dateLabel')!.innerText;

    document.getElementById('financeModal')!.classList.remove('hidden');
    // @ts-ignore
    if (window.lucide) window.lucide.createIcons();
}

function closeFinanceModal() {
    document.getElementById('financeModal')!.classList.add('hidden');
    document.getElementById('financeSettings')!.classList.add('hidden');
}

function toggleFinanceSettings() {
    document.getElementById('financeSettings')!.classList.toggle('hidden');
    // @ts-ignore
    if (window.lucide) window.lucide.createIcons();
}

function saveProfitRate() {
    const val = parseFloat((document.getElementById('profitInput') as HTMLInputElement).value);
    if (isNaN(val) || val < 0) return showToast('أدخل رقم صحيح');
    profitRate = val;
    localStorage.setItem('at_profit_rate', profitRate.toString());
    document.getElementById('financeSettings')!.classList.add('hidden');
    openFinanceModal();
    showToast(`تم تعديل مكسبك لـ ${profitRate} ج/أوردر 💰`);
}

function clearDelivered() {
    showConfirm('مسح كل الأوردرات المُوصَّلة وبدء حساب جديد؟', () => {
        orders = orders.filter(o => o.section !== 'تم التوصيل');
        saveData(); renderOrders(); closeFinanceModal();
        showToast('تمت التصفية — حساب جديد ✅');
    });
}

function shareFinanceReport() {
    const f  = calcFinance();
    const d  = new Date();
    const days = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
    const txt = `✈️ حسابات عمار الطيار
📅 ${days[d.getDay()]} ${d.toLocaleDateString('ar-EG')}
━━━━━━━━━━━━━━
📦 أوردرات مُوصَّلة: ${f.count}
💵 إجمالي التحصيل: ${f.total.toLocaleString()} ج
💰 مكسبي (${profitRate} ج × ${f.count}): ${f.profit.toLocaleString()} ج
🏢 توريد الشركة: ${f.company.toLocaleString()} ج
⏳ كاش معلّق: ${f.pending.toLocaleString()} ج
━━━━━━━━━━━━━━
✅ نسبة الإنجاز: ${orders.length ? Math.round((f.count/orders.length)*100) : 0}%`;

    window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank');
}

/* ══ GEMINI AI ══ */
async function aiSmartParse() {
    const text = (document.getElementById('rawText') as HTMLTextAreaElement).value.trim();
    if (!text) return showToast('الصق نصاً أولاً 📋');

    const btn = document.getElementById('parseBtn') as HTMLButtonElement;
    const orig = btn.innerText;
    btn.innerText = '⏳ جاري الفهم...'; btn.disabled = true;
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite-preview',
            contents: `استخرج الاسم والهاتف والعنوان والمبلغ من: ${text}`,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        name: { type: Type.STRING },
                        phone: { type: Type.STRING },
                        address: { type: Type.STRING },
                        cod: { type: Type.NUMBER }
                    }
                }
            }
        });

        const responseText = response.text;
        if (responseText) {
            const d = JSON.parse(responseText);
            if (d.name) (document.getElementById('custName') as HTMLInputElement).value = d.name;
            if (d.phone) (document.getElementById('custPhone') as HTMLInputElement).value = d.phone;
            if (d.address) (document.getElementById('custAddr') as HTMLInputElement).value = d.address;
            if (d.cod) (document.getElementById('custCod') as HTMLInputElement).value = d.cod.toString();
            showToast('تم التحليل بنجاح! ✨');
        }
    } catch(e) { 
        console.error(e);
        showToast('خطأ في التحليل'); 
    }
    finally { btn.innerText = orig; btn.disabled = false; }
}

async function aiSmartParseImage(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;

    const btn = document.getElementById('parseImgBtn') as HTMLButtonElement;
    const orig = btn.innerHTML;
    btn.innerHTML = '<i data-lucide="loader" class="animate-spin" size="14"></i> جاري...'; 
    btn.disabled = true;
    
    // Show preview
    const reader = new FileReader();
    reader.onload = async (e) => {
        const imgSrc = e.target?.result as string;
        
        const previewContainer = document.getElementById('imagePreviewContainer');
        const previewImg = document.getElementById('imagePreview') as HTMLImageElement;
        if (previewContainer && previewImg) {
            previewImg.src = imgSrc;
            previewContainer.classList.remove('hidden');
        }

        try {
            showToast('جاري قراءة الصورة محلياً... قد يستغرق بعض الوقت ⏳');
            
            const { data: { text } } = await Tesseract.recognize(
                imgSrc,
                'ara+eng',
                { logger: m => console.log(m) }
            );

            // Local Regex Parsing
            const phoneMatch = text.match(/(0\d[\s\-]?\d{9}|\+2\d{11})/);
            const codMatch = text.match(/([0-9\.,]{2,6})\s*(جنيه|ج\.م|EGP|LE|ج)/i) || 
                             text.match(/(?:المبلغ|حساب|الاجمالي|اجمالي|cod)[\s:]*([0-9\.,]{2,6})/i);
            
            let phone = phoneMatch ? phoneMatch[1].replace(/[\s\-]/g,'') : '';
            let codStr = codMatch ? (codMatch[1] || codMatch[2]).replace(/[^\d]/g, '') : '';
            
            let name = '';
            let address = '';
            const lines = text.split('\n').map(l => l.trim()).filter(l => l);
            
            for (const line of lines) {
                if (/(اسم|العميل|المستلم)/i.test(line)) {
                    let n = line.replace(/.*(اسم|العميل|المستلم)[\s:]*/i, '').replace(/[-_=*]/g, '').trim();
                    if (n && !name && n.length > 2) name = n;
                }
                if (/(عنوان|منطقة|شارع|محافظة|مدينة)/i.test(line)) {
                    let a = line.replace(/.*(عنوان|منطقة|شارع|محافظة|مدينة)[\s:]*/i, '').replace(/[-_=*]/g, '').trim();
                    if (a && !address && a.length > 5) address = a;
                }
            }
            
            // Fallback address picking
            if (!address && lines.length > 0) {
                const longLines = lines.filter(l => l.length > 15 && !l.includes(phone) && !/(اسم|مبلغ|سعر)/i.test(l));
                if (longLines.length > 0) {
                    address = longLines[0];
                }
            }

            if (name) (document.getElementById('custName') as HTMLInputElement).value = name;
            if (phone) (document.getElementById('custPhone') as HTMLInputElement).value = phone;
            if (address) (document.getElementById('custAddr') as HTMLInputElement).value = address;
            if (codStr) (document.getElementById('custCod') as HTMLInputElement).value = codStr;
            
            showToast('تم استخراج البيانات من الصورة محلياً بنجاح! ✨');
            
        } catch (error) {
            console.error(error);
            showToast('خطأ في تحليل الصورة محلياً');
        } finally {
            btn.innerHTML = orig;
            btn.disabled = false;
            // @ts-ignore
            if (window.lucide) window.lucide.createIcons();
        }
    };
    reader.readAsDataURL(file);
}

function clearImage() {
    const input = document.getElementById('invoiceImage') as HTMLInputElement;
    if (input) input.value = '';
    const previewContainer = document.getElementById('imagePreviewContainer');
    if (previewContainer) previewContainer.classList.add('hidden');
}

async function aiOptimizeRoute() {
    const onWay = orders.filter(o => o.section === 'في الطريق');
    if (onWay.length < 2) return showToast('أضف طلبين على الأقل 📦');
    
    showToast('جاري حساب أسرع مسار جغرافي... 🚚');
    try {
        const addrs  = onWay.map((o,i) => `${i}: ${o.address}`).join(' | ');
        
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `رتب فهارس العناوين التالية من الأقرب للأبعد لعمل مسار توصيل مثالي. أعد الأرقام فقط مفصولة بفاصلة. العناوين: ${addrs}`,
            config: {
                tools: [{ googleMaps: {} }]
            }
        });
        
        const resText = response.text;
        if (resText) {
            const match = resText.match(/\d+/g);
            if (match) {
                const sortedIndices = match.map(Number);
                const sorted = sortedIndices.map(i => onWay[i]).filter(Boolean);
                
                // Append any missing ones just in case
                const missing = onWay.filter(o => !sorted.includes(o));
                const finalSorted = [...sorted, ...missing];
                
                orders = [...finalSorted, ...orders.filter(o => o.section !== 'في الطريق')];
                saveData(); 
                renderOrders(); 
                showToast('تم ترتيب المسار! 🚀');
            } else {
                showToast('لم يتم العثور على مسار صالح');
            }
        }
    } catch(e) { 
        console.error(e);
        showToast('عذراً، تعذر الاتصال بالذكاء الاصطناعي'); 
    }
}

/* ══ TABS ══ */
function setTab(tab: string) {
    currentTab = tab;
    document.querySelectorAll('.tab-item').forEach(el =>
        el.classList.toggle('active-tab', (el as HTMLElement).innerText.includes(tab.replace('📊 ','')))
    );
    const navMap: Record<string, string> = { 'في الطريق':'bn0','مؤجل':'bn1','📊 إحصائيات':'bn3' };
    ['bn0','bn1','bn3','bn4'].forEach(id => document.getElementById(id)?.classList.remove('on'));
    if (navMap[tab]) document.getElementById(navMap[tab])?.classList.add('on');
    renderOrders();
}

/* ══ SORT ══ */
function sortBy(mode: string) {
    sortMode = mode;
    const map: Record<string, string> = {time:'sTime', cod:'sCodB', urgent:'sUrgent'};
    document.querySelectorAll('.s-btn').forEach(b => b.classList.remove('on'));
    document.getElementById(map[mode])?.classList.add('on');
    renderOrders();
}

/* ══ RENDER ══ */
function renderOrders() {
    const list     = document.getElementById('ordersList')!;
    const statsV   = document.getElementById('statsView')!;
    const sortBar  = document.getElementById('sortBar')!;
    const progCard = document.getElementById('progCard')!;
    const search   = (document.getElementById('searchInput') as HTMLInputElement).value.toLowerCase().trim();

    /* counts */
    const nW  = orders.filter(o => o.section==='في الطريق').length;
    const nD  = orders.filter(o => o.section==='مؤجل').length;
    const nOk = orders.filter(o => o.section==='تم التوصيل').length;
    const myProfit = nOk * profitRate;

    document.getElementById('sW')!.innerText  = nW.toString();
    document.getElementById('sD')!.innerText  = nD.toString();
    document.getElementById('sOk')!.innerText = nOk.toString();
    document.getElementById('sProfitH')!.innerText = myProfit > 999 ? (myProfit/1000).toFixed(1)+'k' : myProfit.toString();

    /* progress */
    const tot = orders.length;
    const pct = tot ? Math.round((nOk/tot)*100) : 0;
    const cod = orders.filter(o => o.section==='تم التوصيل').reduce((s,o) => s+(+o.cod||0), 0);
    document.getElementById('progBar')!.style.width = pct+'%';
    document.getElementById('progPct')!.innerText   = pct+'%';
    document.getElementById('progLbl')!.innerText   = `${nOk} من ${tot} أوردر`;
    document.getElementById('progCod')!.innerText   = `محصّل: ${cod.toLocaleString()} ج`;
    progCard.classList.toggle('hidden', tot === 0);

    /* stats tab */
    if (currentTab === '📊 إحصائيات') {
        list.classList.add('hidden'); statsV.classList.remove('hidden');
        sortBar.classList.add('hidden');
        renderStats(statsV, nW, nD, nOk, cod, tot);
        return;
    }
    list.classList.remove('hidden'); statsV.classList.add('hidden');

    let filtered = orders.filter(o =>
        o.section === currentTab &&
        (!search ||
            o.customerName?.toLowerCase().includes(search) ||
            o.address?.toLowerCase().includes(search) ||
            o.phone?.includes(search))
    );
    if (sortMode==='cod')    filtered.sort((a,b) => (+b.cod||0)-(+a.cod||0));
    if (sortMode==='urgent') filtered.sort((a,b) => (b.urgent?1:0)-(a.urgent?1:0));

    sortBar.classList.toggle('hidden', filtered.length < 2);

    if (!filtered.length) {
        const em: Record<string, string> = {'في الطريق':'🚀','مؤجل':'⏳','تم التوصيل':'✅'};
        list.innerHTML = `
            <div class="py-20 text-center">
                <div class="text-5xl mb-3">${em[currentTab]||'📦'}</div>
                <p class="font-bold" style="color:var(--sub)">لا توجد بيانات متاحة</p>
                <p class="text-xs mt-1" style="color:var(--sub)">اضغط + لإضافة أوردر جديد</p>
            </div>`;
        // @ts-ignore
        if (window.lucide) window.lucide.createIcons(); return;
    }

    list.innerHTML = filtered.map((o, idx) => {
        const sc = o.section==='تم التوصيل'?'s-done':o.section==='مؤجل'?'s-late':'s-way';
        const sl = o.section==='تم التوصيل'?'✅ تم التوصيل':o.section==='مؤجل'?'⏳ مؤجل':'🚀 في الطريق';
        return `
        <div class="order-card card p-5" style="animation-delay:${idx*.04}s">
            <div class="flex justify-between items-start mb-4">
                <div class="space-y-1.5">
                    <div class="flex items-center gap-1.5">
                        ${o.urgent ? '<span class="text-orange-500">🔥</span>' : ''}
                        <h3 class="font-black text-base" style="color:var(--text)">${o.customerName}</h3>
                    </div>
                    <div class="flex items-center gap-1.5">
                        <span class="text-[9px] px-2 py-0.5 rounded-full font-bold ${sc}">${sl}</span>
                        <span class="text-[9px] font-mono" style="color:var(--sub)">#${o.id}</span>
                    </div>
                </div>
                <div class="rounded-2xl px-3 py-2 text-center" style="background:var(--input)">
                    <span class="text-xl font-black block" style="color:var(--primary)">${o.cod||0}</span>
                    <span class="text-[8px] font-bold uppercase" style="color:var(--sub)">جنيه</span>
                </div>
            </div>

            <div class="p-3 rounded-2xl mb-3 flex gap-2 items-start text-xs" style="background:var(--input)">
                <div class="p-1.5 rounded-lg shadow-sm shrink-0" style="background:var(--card)">
                    <i data-lucide="map-pin" size="12" class="text-red-500"></i>
                </div>
                <span class="line-clamp-2 leading-relaxed font-bold" style="color:var(--sub)">${o.address}</span>
            </div>

            ${o.note ? `<div class="px-3 py-1.5 rounded-xl mb-3 flex gap-1.5 items-center text-xs" style="background:#fefce8;color:#854d0e"><i data-lucide="sticky-note" size="11"></i>${o.note}</div>` : ''}

            <div class="flex gap-2">
                <a href="tel:${o.phone}"
                    class="flex-1 bg-green-500 text-white py-3.5 rounded-2xl font-bold flex items-center justify-center gap-1.5 text-xs active:scale-95 active:bg-green-600 transition-all">
                    <i data-lucide="phone" size="15"></i> اتصال
                </a>
                <button onclick="window.openWA('${o.phone}','${encodeURIComponent(o.address)}','${o.cod||0}')"
                    class="flex-1 bg-emerald-100 text-emerald-700 py-3.5 rounded-2xl font-bold flex items-center justify-center gap-1.5 text-xs active:scale-95 transition-all">
                    <i data-lucide="message-circle" size="15"></i> واتساب
                </button>
                <button onclick="window.openMaps('${encodeURIComponent(o.address)}')"
                    class="px-3 rounded-2xl text-xs active:scale-95 transition-all" style="background:var(--input);color:var(--primary)">
                    <i data-lucide="map" size="16"></i>
                </button>
                <button onclick="window.openStatusModal('${o.id}')"
                    class="px-3 rounded-2xl text-xs active:scale-95 transition-all" style="background:var(--input);color:#7c3aed">
                    <i data-lucide="refresh-cw" size="16"></i>
                </button>
                <button onclick="window.editOrder('${o.id}')"
                    class="px-3 rounded-2xl text-xs active:scale-95 transition-all" style="background:var(--input);color:var(--sub)">
                    <i data-lucide="edit-3" size="16"></i>
                </button>
                <button onclick="window.deleteOrder('${o.id}')"
                    class="px-3 rounded-2xl text-xs active:scale-95 transition-all" style="background:#fef2f2;color:#dc2626">
                    <i data-lucide="trash-2" size="16"></i>
                </button>
            </div>
        </div>`;
    }).join('');
    // @ts-ignore
    if (window.lucide) window.lucide.createIcons();
}

/* ══ STATS VIEW ══ */
function renderStats(el: HTMLElement, nW: number, nD: number, nOk: number, cod: number, tot: number) {
    const f    = calcFinance();
    const rate = tot ? Math.round((nOk/tot)*100) : 0;

    const bar = (lbl: string, v: number, color: string) => {
        const p = tot ? Math.round((v/tot)*100) : 0;
        return `<div class="mb-3">
            <div class="flex justify-between text-[10px] mb-1">
                <span style="color:var(--sub)">${lbl}</span>
                <span class="font-bold" style="color:var(--text)">${v} (${p}%)</span>
            </div>
            <div class="h-2 rounded-full" style="background:var(--border)">
                <div style="width:${p}%;background:${color};height:100%;border-radius:99px;transition:width .6s"></div>
            </div></div>`;
    };

    el.innerHTML = `
    <!-- Delivery Stats -->
    <div class="grid grid-cols-2 gap-3">
        <div class="card p-4 text-center">
            <div class="text-3xl font-black" style="color:var(--primary)">${nOk}</div>
            <div class="text-xs font-bold mt-1" style="color:var(--sub)">تم التوصيل ✅</div>
        </div>
        <div class="card p-4 text-center">
            <div class="text-3xl font-black text-green-500">${rate}%</div>
            <div class="text-xs font-bold mt-1" style="color:var(--sub)">نسبة النجاح 🎯</div>
        </div>
    </div>

    <!-- Finance Stats ★ NEW ★ -->
    <div class="card p-4" style="border-color:#bbf7d0;background:#f0fdf4">
        <p class="text-xs font-black mb-3 text-emerald-700">💰 ملخص الحسابات</p>
        <div class="grid grid-cols-3 gap-2 text-center">
            <div>
                <p class="text-lg font-black text-emerald-800">${f.profit.toLocaleString()}</p>
                <p class="text-[9px] font-bold text-emerald-600">مكسبي</p>
            </div>
            <div>
                <p class="text-lg font-black text-blue-800">${f.total.toLocaleString()}</p>
                <p class="text-[9px] font-bold text-blue-600">التحصيل</p>
            </div>
            <div>
                <p class="text-lg font-black text-amber-800">${f.company.toLocaleString()}</p>
                <p class="text-[9px] font-bold text-amber-600">للشركة</p>
            </div>
        </div>
        <div class="mt-3 pt-3 border-t border-emerald-200 flex justify-between items-center">
            <span class="text-[10px] text-emerald-600 font-bold">معدل ${profitRate} ج/أوردر</span>
            <button onclick="window.openFinanceModal()" class="text-[10px] bg-emerald-600 text-white px-3 py-1 rounded-lg font-bold active:scale-90">تفاصيل أكثر</button>
        </div>
    </div>

    <!-- Distribution Chart -->
    <div class="card p-4">
        <p class="text-xs font-black mb-4" style="color:var(--text)">📊 توزيع الأوردرات</p>
        ${bar('🚀 في الطريق',   nW,  '#3b82f6')}
        ${bar('⏳ مؤجل',        nD,  '#f59e0b')}
        ${bar('✅ تم التوصيل', nOk, '#22c55e')}
    </div>

    <!-- Pending Cash -->
    ${f.pending > 0 ? `
    <div class="card p-4 flex items-center gap-3">
        <span class="text-2xl">⏳</span>
        <div>
            <p class="font-bold text-sm" style="color:var(--text)">${f.pending.toLocaleString()} ج معلّقة</p>
            <p class="text-xs" style="color:var(--sub)">كاش لم يُحصَّل بعد</p>
        </div>
    </div>` : ''}

    <!-- Report Buttons -->
    <button onclick="window.buildReport()"
        class="w-full bg-gradient-to-r from-blue-600 to-indigo-700 text-white py-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 active:scale-95 shadow-xl">
        <i data-lucide="share-2" size="16"></i> مشاركة تقرير الأوردرات 🦅
    </button>
    <button onclick="window.openFinanceModal()"
        class="w-full bg-gradient-to-r from-emerald-600 to-teal-600 text-white py-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 active:scale-95 shadow-xl">
        <i data-lucide="wallet" size="16"></i> مشاركة تقرير الحسابات 💰
    </button>
    <button onclick="window.confirmClear()"
        class="w-full py-4 rounded-2xl font-bold text-sm active:scale-95" style="background:#fef2f2;color:#dc2626">
        🗑️ مسح الأوردرات المُوصَّلة
    </button>`;
    // @ts-ignore
    if (window.lucide) window.lucide.createIcons();
}

/* ══ REPORT ══ */
function buildReport() {
    const d    = new Date();
    const days = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
    const f    = calcFinance();

    reportTxt = `✈️ تقرير عمار الطيار
📅 ${days[d.getDay()]} ${d.toLocaleDateString('ar-EG')}
━━━━━━━━━━━━━━
📦 وُصّل: ${f.count} / ${orders.length} أوردر
🚀 في الطريق: ${orders.filter(o=>o.section==='في الطريق').length}
⏳ مؤجل: ${orders.filter(o=>o.section==='مؤجل').length}
━━━━━━━━━━━━━━
💵 إجمالي التحصيل: ${f.total.toLocaleString()} ج
💰 مكسبي: ${f.profit.toLocaleString()} ج
🏢 توريد الشركة: ${f.company.toLocaleString()} ج
⏳ معلّق: ${f.pending.toLocaleString()} ج
━━━━━━━━━━━━━━
${f.delivered.map((o,i)=>`${i+1}. ${o.customerName} — ${o.cod||0} ج`).join('\n')||'لا يوجد'}`;

    document.getElementById('reportText')!.innerText = reportTxt;
    document.getElementById('reportModal')!.classList.remove('hidden');
    // @ts-ignore
    if (window.lucide) window.lucide.createIcons();
}

function shareReport(type: string) {
    if (type==='copy') navigator.clipboard?.writeText(reportTxt).then(()=>showToast('تم النسخ 📋')).catch(()=>showToast('فشل النسخ'));
    else window.open(`https://wa.me/?text=${encodeURIComponent(reportTxt)}`, '_blank');
}
function closeReportModal() { document.getElementById('reportModal')!.classList.add('hidden'); }

/* ══ FORM ══ */
document.getElementById('orderForm')!.onsubmit = e => {
    e.preventDefault();
    const id = (document.getElementById('orderId') as HTMLInputElement).value || Math.random().toString(36).substr(2,5).toUpperCase();
    const data = {
        id,
        customerName: (document.getElementById('custName') as HTMLInputElement).value.trim(),
        phone:        (document.getElementById('custPhone') as HTMLInputElement).value.trim(),
        address:      (document.getElementById('custAddr') as HTMLTextAreaElement).value.trim(),
        cod:          (document.getElementById('custCod') as HTMLInputElement).value || 0,
        note:         (document.getElementById('custNote') as HTMLInputElement).value.trim(),
        urgent:       (document.getElementById('custUrgent') as HTMLInputElement).checked,
        section:      (document.getElementById('custSec') as HTMLSelectElement).value,
        createdAt:    new Date().toISOString()
    };
    const idx = orders.findIndex(o => o.id === id);
    if (idx > -1) orders[idx] = data; else orders.unshift(data);
    saveData(); closeModal(); renderOrders();
    showToast('تم الحفظ في قاعدة بيانات الطيار 🦅');
};

function editOrder(id: string) {
    const o = orders.find(o => o.id===id); if (!o) return;
    (document.getElementById('orderId') as HTMLInputElement).value      = o.id;
    (document.getElementById('custName') as HTMLInputElement).value     = o.customerName;
    (document.getElementById('custPhone') as HTMLInputElement).value    = o.phone;
    (document.getElementById('custAddr') as HTMLTextAreaElement).value     = o.address;
    (document.getElementById('custCod') as HTMLInputElement).value      = o.cod;
    (document.getElementById('custNote') as HTMLInputElement).value     = o.note||'';
    (document.getElementById('custUrgent') as HTMLInputElement).checked = !!o.urgent;
    (document.getElementById('custSec') as HTMLSelectElement).value      = o.section;
    document.getElementById('modalTitle')!.innerText = '📝 تعديل بيانات الأوردر';
    openModal();
}

function deleteOrder(id: string) {
    showConfirm('حذف هذا الأوردر؟', () => {
        orders = orders.filter(o => o.id !== id);
        saveData(); renderOrders(); showToast('تم الحذف 🗑️');
    });
}

function confirmClear() {
    showConfirm('مسح كل الأوردرات المُوصَّلة؟ لا يمكن التراجع.', () => {
        orders = orders.filter(o => o.section !== 'تم التوصيل');
        saveData(); renderOrders(); showToast('تم المسح ✅');
    });
}

/* ══ STATUS MODAL ══ */
function openStatusModal(id: string) {
    currentStatusId = id;
    document.getElementById('statusModal')!.classList.remove('hidden');
    // @ts-ignore
    if (window.lucide) window.lucide.createIcons();
}
function closeStatusModal() {
    document.getElementById('statusModal')!.classList.add('hidden');
    currentStatusId = null;
}
function changeStatus(status: string) {
    const o = orders.find(o => o.id===currentStatusId); if (!o) return;
    o.section = status; saveData(); renderOrders(); closeStatusModal();
    showToast(`نُقل إلى: ${status} ✅`);
}

/* ══ MODAL HELPERS ══ */
function showConfirm(message: string, onConfirm: () => void) {
    const modal = document.getElementById('confirmModal');
    const msgEl = document.getElementById('confirmMessage');
    const yesBtn = document.getElementById('confirmYesBtn');
    
    if (modal && msgEl && yesBtn) {
        msgEl.innerText = message;
        yesBtn.onclick = () => {
            closeConfirmModal();
            onConfirm();
        };
        modal.classList.remove('hidden');
        // @ts-ignore
        if (window.lucide) window.lucide.createIcons();
    }
}

function closeConfirmModal() {
    document.getElementById('confirmModal')?.classList.add('hidden');
}

function openModal()  { document.getElementById('orderModal')!.classList.remove('hidden'); 
    // @ts-ignore
    if (window.lucide) window.lucide.createIcons(); 
}
function closeModal() {
    document.getElementById('orderModal')!.classList.add('hidden');
    (document.getElementById('orderForm') as HTMLFormElement).reset();
    (document.getElementById('orderId') as HTMLInputElement).value = '';
    document.getElementById('modalTitle')!.innerText = '📦 إضافة أوردر جديد';
    clearImage();
}

/* ══ TOAST ══ */
function showToast(msg: string) {
    const t = document.getElementById('toast') as any;
    document.getElementById('toastMsg')!.innerText = msg;
    t.classList.add('show');
    clearTimeout(t._t);
    t._t = setTimeout(() => t.classList.remove('show'), 3200);
}

/* ══ LINKS ══ */
function openWA(phone: string, addr: string, cod: string) {
    window.open(`https://wa.me/2${phone}?text=${encodeURIComponent(`معاك عمار الطيار ✈️\nمعاك أوردر بـ ${cod} جنيه\n📍 ${decodeURIComponent(addr)}`)}`, '_blank');
}
function openMaps(addr: string) { window.open(`https://maps.google.com?q=${addr}`, '_blank'); }

/* ══ ATTACH TO WINDOW ══ */
(window as any).toggleDark = toggleDark;
(window as any).openFinanceModal = openFinanceModal;
(window as any).aiOptimizeRoute = aiOptimizeRoute;
(window as any).openModal = openModal;
(window as any).setTab = setTab;
(window as any).sortBy = sortBy;
(window as any).closeFinanceModal = closeFinanceModal;
(window as any).toggleFinanceSettings = toggleFinanceSettings;
(window as any).saveProfitRate = saveProfitRate;
(window as any).clearDelivered = clearDelivered;
(window as any).shareFinanceReport = shareFinanceReport;
(window as any).aiSmartParse = aiSmartParse;
(window as any).aiSmartParseImage = aiSmartParseImage;
(window as any).clearImage = clearImage;
(window as any).closeModal = closeModal;
(window as any).showConfirm = showConfirm;
(window as any).closeConfirmModal = closeConfirmModal;
(window as any).closeStatusModal = closeStatusModal;
(window as any).changeStatus = changeStatus;
(window as any).closeReportModal = closeReportModal;
(window as any).shareReport = shareReport;
(window as any).openWA = openWA;
(window as any).openMaps = openMaps;
(window as any).openStatusModal = openStatusModal;
(window as any).editOrder = editOrder;
(window as any).deleteOrder = deleteOrder;
(window as any).buildReport = buildReport;
(window as any).confirmClear = confirmClear;
(window as any).renderOrders = renderOrders;

/* ══ INIT ══ */
renderOrders();
// @ts-ignore
if (window.lucide) window.lucide.createIcons();
