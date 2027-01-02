

/* ---- bundled inline script 1 ---- */
(function(){
  function keepNativeCameraOrientation(){
    const v=document.getElementById('camera-video');
    if(v){ v.style.setProperty('transform','none','important'); v.style.removeProperty('rotate'); }
  }
  window.__cameraOrientationBase=function(){ return 0; };
  window.__cameraOrientationDelta=function(){ return 0; };
  window.__applyCameraOrientationLock=keepNativeCameraOrientation;
  window.addEventListener('orientationchange',()=>setTimeout(keepNativeCameraOrientation,100),{passive:true});
  window.addEventListener('resize',()=>setTimeout(keepNativeCameraOrientation,100),{passive:true});
})();


/* ---- bundled inline script 2 ---- */
// ----------------------------------------------------
        // 1. FIREBASE INITIALIZATION
        // ----------------------------------------------------
        const firebaseConfig = {
            apiKey: "AIzaSyDxJ1ntoGQa6QYddVJ14p4T7MkAWHo2hVE",
            authDomain: "visit-report-ea224.firebaseapp.com",
            databaseURL: "https://visit-report-ea224-default-rtdb.firebaseio.com",
            projectId: "visit-report-ea224",
            storageBucket: "visit-report-ea224.firebasestorage.app",
            messagingSenderId: "953755598012",
            appId: "1:953755598012:web:887870ebebb3fb1ab024b9",
            measurementId: "G-X1P16D5JP2"
        };

        const runtimeScriptIntegrity = Object.freeze({
            'xlsx': 'sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT',
            'chart': 'sha384-vsrfeLOOY6KuIYKDlmVH5UiBmgIdB1oEf7p01YgWHuqmOHfZr374+odEv96n9tNC',
            'firebase-app': 'sha384-4gq9w/AGf72FXdNQ3Kn3EqWP7633NbCMjpYHt8YCZyXf23o2opcuAr4cif41tLrC',
            'firebase-auth': 'sha384-xtdq4MQqPj1dB5DQsuw9O7dh4kHhMP/Wp5u8O1jiaWiou13ZfJIgiccjtVK2pBhL',
            'firebase-database': 'sha384-5PDE6CZvnNIJI5xu68GIFoOO3U73lAnRLBwPBmmKjWnYnYwKEHWr/ghtGooEOXGb',
        });
        const runtimeScriptPromises = new Map();
        function loadRuntimeScript(key, src) {
            if (runtimeScriptPromises.has(key)) return runtimeScriptPromises.get(key);
            const promise = new Promise((resolve, reject) => {
                const script = document.createElement('script');
                if (!runtimeScriptIntegrity[key]) { reject(new Error('Unapproved runtime library')); return; }
                script.integrity = runtimeScriptIntegrity[key];
                script.crossOrigin = 'anonymous';
                script.src = src;
                script.async = true;
                script.dataset.runtimeLibrary = key;
                const timeout=setTimeout(()=>{script.remove();reject(new Error(key+' library load timed out. Check connection and refresh.'));},12000);
                script.onload=()=>{clearTimeout(timeout);resolve(true);};
                script.onerror=()=>{clearTimeout(timeout);script.remove();reject(new Error(key+' library could not load.'));};
                document.head.appendChild(script);
            });
            runtimeScriptPromises.set(key, promise);
            promise.catch(() => runtimeScriptPromises.delete(key));
            return promise;
        }

        const firebaseSdkBase = 'https://www.gstatic.com/firebasejs/10.8.0/';
        async function ensureFirebaseSdk({authOnly = false} = {}) {
            if (!window.firebase || typeof window.firebase.initializeApp !== 'function') {
                await loadRuntimeScript('firebase-app', firebaseSdkBase + 'firebase-app-compat.js');
            }
            if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
            const authReady = firebase.auth || loadRuntimeScript('firebase-auth', firebaseSdkBase + 'firebase-auth-compat.js');
            if (authOnly) return authReady;
            await Promise.all([
                authReady,
                firebase.database || loadRuntimeScript('firebase-database', firebaseSdkBase + 'firebase-database-compat.js')
            ]);
            return initializeFirebaseServices();
        }

        function ensureChartSdk() {
            if (window.Chart) return Promise.resolve(true);
            return loadRuntimeScript('chart', 'https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js');
        }

        function ensureXlsxSdk() {
            if (window.XLSX) return Promise.resolve(true);
            return loadRuntimeScript('xlsx', 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js');
        }

        function loadPostLoginLibraries() {
            // Firebase is the only login-critical network dependency. Chart waits for an
            // idle period and XLSX is fetched only when the user actually uses Excel.
            ensureFirebaseSdk().catch(err => {
                console.warn('Firebase SDK load failed:', err);
                scheduleEmbeddedMasterFallback(0);
            });
            const loadChart = () => ensureChartSdk()
                .then(() => { try { renderDashboardVisitChart(); } catch (e) {} })
                .catch(err => console.warn('Chart library load failed:', err));
            if ('requestIdleCallback' in window) requestIdleCallback(loadChart, {timeout: 2500});
            else setTimeout(loadChart, 1200);
        }

        let currentUser = null;
        let db = null;
        let dmsSignOutPromise=Promise.resolve();
        let firebaseConnectionMonitorStarted = false;
        const activeFirebaseSubscriptions=new Set();
        function installFirebaseSubscriptionTracking(){
            const prototype=firebase.database.Query.prototype;
            if(prototype.dmsTracked)return;
            const originalOn=prototype.on;
            prototype.on=function(event,callback,...rest){
                const generation=appSessionGeneration;
                const wrapped=typeof callback==='function'?(...args)=>{if(currentUser&&(generation===appSessionGeneration||String(this).includes('.info/connected')))callback(...args);}:callback;
                const value=originalOn.call(this,event,wrapped,...rest);
                activeFirebaseSubscriptions.add({query:this,event,callback:wrapped});return value;
            };
            prototype.dmsTracked=true;
        }
        function stopPrivateFirebaseSubscriptions(){
            db?.stopScopedReads?.();
            if(window.closePerformance)window.closePerformance();
            window.DmsTargets?.close();
            for(const subscription of activeFirebaseSubscriptions){try{subscription.query.off(subscription.event,subscription.callback);}catch(_){}}
            activeFirebaseSubscriptions.clear();firebaseListenersStarted=false;firebaseConnectionMonitorStarted=false;
            morningReportRealtimeRef=null;afternoonReportRealtimeRef=null;kycRealtimeRef=null;liveUpdateSignalRef=null;liveUpdateSignalReady=false;
            morningRealtimeToken++;afternoonRealtimeToken++;lastLiveRefreshAt=0;liveRefreshPromise=null;
            try{dmsSignOutPromise=firebase.auth().signOut().catch(()=>{});}catch(_){}
        }
        function attachFirebaseConnectionMonitor() {
            if (!db || firebaseConnectionMonitorStarted) return;
            firebaseConnectionMonitorStarted = true;
            db.ref('.info/connected').on('value', snapshot => {
                // Force one authoritative read after reconnect. This covers mobile
                // browsers that resume a suspended tab without replaying every event.
                if (snapshot.val() === true && document.body?.classList.contains('app-logged-in')) {
                    setTimeout(() => { try { recordLoginSession();refreshAllLiveData(); } catch (_) {} }, 150);
                }
            }, err => console.warn('Firebase connection monitor error:', err));
        }
        function initializeFirebaseServices() {
            if (db){attachFirebaseConnectionMonitor();return db;}
            try {
                if (!window.firebase || typeof window.firebase.initializeApp !== 'function') return null;
                if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(firebaseConfig);
                db = DmsSecureData.database(firebase.database(),securePrivateRead);
                installFirebaseSubscriptionTracking();
                attachFirebaseConnectionMonitor();
                if(currentUser)setTimeout(()=>{recordLoginSession();window.DmsVisitFeedback?.start();},0);
                // If a user logged in while the deferred SDK was still loading,
                // start realtime services as soon as Firebase becomes available.
                if (document.body && document.body.classList.contains('app-logged-in')) {
                    setTimeout(() => {
                        try { initApp(); } catch (e) { console.error('Firebase app initialization failed:', e); }
                        // Login may finish before the deferred Firebase SDK. Reconcile
                        // immediately instead of waiting for another login or refresh.
                        try { refreshAllLiveData(true); } catch (e) { console.error('Initial cloud refresh failed:', e); }
                    }, 0);
                }
                return db;
            } catch (firebaseInitError) {
                console.error('Firebase initialization failed; local login/UI will still work:', firebaseInitError);
                return null;
            }
        }
        // Initialize immediately when Firebase is already available.
        initializeFirebaseServices();

        // ----------------------------------------------------
        // BROWSER CACHE / REALTIME SYNC
        // Firebase is the source of truth. LocalStorage is only a
        // short-lived fallback so old/stale data is automatically
        // removed instead of being shown indefinitely.
        // ----------------------------------------------------
        const APP_CACHE_VERSION = '2026-12-12-automatic-release-v294';
                // Remove old automatic-reload parameters without reloading the page.
        try {
            const cleanUrl=new URL(location.href);
            if(cleanUrl.searchParams.has('_apprefresh')||cleanUrl.searchParams.has('_appcheck')){
                cleanUrl.searchParams.delete('_apprefresh');cleanUrl.searchParams.delete('_appcheck');
                history.replaceState(null,'',cleanUrl.pathname+cleanUrl.search+cleanUrl.hash);
            }
        } catch (_) {}
        const UDDOKTA_MASTER_META_KEY = 'dms_uddokta_master_authority';
        const UDDOKTA_MASTER_META_PATH = 'uddokta_master_meta';
        const UDDOKTA_CACHE_KEY = 'dms_uddokta_master';
        const UDDOKTA_CACHE_META_KEY = 'dms_uddokta_master_meta';
        const REPORTS_CACHE_KEY = 'dms_visit_reports_fast_cache_v8';
        const UDDOKTA_CACHE_TTL = 5 * 60 * 1000; // 5 minutes fallback only
        const privateDataStorage=(()=>{const values=new Map();return {
            getItem:key=>currentUser?values.get(String(key))??null:null,
            setItem:(key,value)=>{if(currentUser)values.set(String(key),String(value));},
            removeItem:key=>values.delete(String(key)),clear:()=>values.clear()
        };})();
        function purgePersistentPrivateData(){
            try{for(const key of [UDDOKTA_CACHE_KEY,UDDOKTA_CACHE_META_KEY,UDDOKTA_MASTER_META_KEY,REPORTS_CACHE_KEY,'dm_app_passwords','morning_report_current','afternoon_report_current','dss_dso_assignments_common'])localStorage.removeItem(key);}catch(_){}
        }
        purgePersistentPrivateData();


        function clearStaleAppCache() {
            try {
                const meta = JSON.parse(privateDataStorage.getItem(UDDOKTA_CACHE_META_KEY) || 'null');
                if (!meta || meta.version !== APP_CACHE_VERSION || !meta.savedAt || (Date.now() - Number(meta.savedAt)) > UDDOKTA_CACHE_TTL) {
                    privateDataStorage.removeItem(UDDOKTA_CACHE_KEY);
                    privateDataStorage.removeItem(UDDOKTA_CACHE_META_KEY);
                }
            } catch (e) {
                privateDataStorage.removeItem(UDDOKTA_CACHE_KEY);
                privateDataStorage.removeItem(UDDOKTA_CACHE_META_KEY);
            }
        }

        function saveUddoktaCache(arr) {
            try {
                privateDataStorage.setItem(UDDOKTA_CACHE_KEY, JSON.stringify(arr));
                privateDataStorage.setItem(UDDOKTA_CACHE_META_KEY, JSON.stringify({version: APP_CACHE_VERSION, savedAt: Date.now()}));
            } catch (e) {}
        }

        clearStaleAppCache();

        // Keep the last known-good data available while Firebase reconnects. Realtime
        // listeners replace it with the latest cloud snapshot as soon as it arrives.
        function clearRuntimeDataCaches() {
            resetSessionFilters();rescopeExcelReports();
            try { localStorage.setItem('dms_last_cloud_sync_request',String(Date.now())); } catch (_) {}
        }

        // Remove obsolete browser-managed app caches/service workers once this
        // version is loaded. These APIs do not touch login passwords.
        try { if('caches' in window)caches.keys().then(keys=>Promise.all(keys.map(k=>caches.delete(k)))).catch(()=>{}); } catch (_) {}
        try { if('serviceWorker' in navigator)navigator.serviceWorker.getRegistrations().then(list=>Promise.all(list.map(r=>r.unregister()))).catch(()=>{}); } catch (_) {}

        // Credentials remain only in this tab's memory for the current login session.
        const fixedUserIds = ['admin','zahangir','alamin','sohag','rubel','shofiq'];
        try { localStorage.removeItem('dm_app_passwords'); } catch (_) {}

        let uddoktaDB = [];
        let EMBEDDED_UDDOKTA_DB = [];
        // Personal data is received from the backend after login, never embedded in public HTML.
        function ensureEmbeddedMasterLoaded() { return Promise.resolve([]); }

        let reportsData = [];
        let capturedPhotoData = null;
        let currentCameraFacing = 'user';
        // Firebase master data is authoritative for Total Uddokta count.
        let uddoktaMasterSynced = false;
        // Total Uddokta source: ONLY the latest Firebase master.
        let authoritativeUddoktaDB = [];
        window.visitNotices = {};
        window.userUpdateNotices = {};
        window.__lastUserUpdateKeys = {};


        // ----------------------------------------------------
        // ROLE / DATA ACCESS CONTROL
        // Admin + DM-Zahangir: all users/data.
        // DSS: only their assigned DSS records.
        // DSO: only their own DSO wallet + assigned Uddokta.
        // ----------------------------------------------------
        function normalizeLoginUserId(raw) {
            let u = String(raw || '').trim().toLowerCase();
            // Canonical DSO user IDs: 01332517801 ... 01332517847.
            if (/^013325178(?:0[1-9]|[1-9]\d)$/.test(u)) return u;
            // Backward-compatible input: old 1332517801... and short 801... are converted to the new user ID.
            if (/^13325178(?:0[1-9]|[1-9]\d)$/.test(u)) return '0' + u;
            if (/^8(?:0[1-9]|[1-9]\d)$/.test(u)) return '013325178' + String(Number(u) - 800).padStart(2, '0');
            if (u === 'dm-zahangir') return 'zahangir';
            return u;
        }

        function getRoleInfo() {
            const u = String(currentUser || '').toLowerCase();
            if (u === 'admin') return { role: 'Admin', all: true };
            if (u === 'zahangir') return { role: 'DM', all: true };
            if (['sohag','alamin','rubel','shofiq'].includes(u)) {
                const map = {
                    sohag: 'MOHOSIN HOSSAIN SOHAG',
                    alamin: 'MD. ALAMIN',
                    // Rubel takes over the existing Imran team key without rewriting historical data.
                    rubel: 'MD. IMRAN HOSSAIN',
                    shofiq: 'MD. SHOFIQ'
                };
                return { role: 'DSS', dssName: map[u] };
            }
            if (/^013325178(?:0[1-9]|[1-9]\d)$/.test(u)) return { role: 'DSO', dsoWallet: u.slice(1), loginId: u };
            return { role: 'Field Staff' };
        }

        function normalizeScopeWallet(value) {
            // Normalize every supported DSO identifier to the same 801-847 key.
            // Master data may contain 801, 01332517801, or 1332517801.
            const digits = String(value || '').replace(/\D/g, '');
            if (!digits) return '';
            if (/^8(?:0[1-9]|[1-9]\d)$/.test(digits)) return String(Number(digits));
            if (/^013325178(?:0[1-9]|[1-9]\d)$/.test(digits)) return String(800 + Number(digits.slice(-2)));
            if (/^13325178(?:0[1-9]|[1-9]\d)$/.test(digits)) return String(800 + Number(digits.slice(-2)));
            return digits.replace(/^0+/, '');
        }

        function dssHasAssignedDso(dssName, dsoWallet) {
            const dss = resolveDssName(dssName);
            const dso = normalizeScopeWallet(dsoWallet);
            if (!dss || !dso) return false;
            const assigned = dssDsoAssignmentIndex.get(dss);
            return !!assigned && assigned.has(dso);
        }

        function getAssignedDsoWalletsForDss(dssName) {
            const dss = resolveDssName(dssName);
            const assigned = dssDsoAssignmentIndex.get(dss);
            return assigned ? new Set(assigned) : new Set();
        }

        function canSeeReport(r) {
            const info = getRoleInfo();
            if (info.role === 'Admin' || info.role === 'DM') return true;
            if (info.role === 'DSS') {
                const allowed = String(info.dssName || '').trim().toUpperCase();
                return dssHasAssignedDso(allowed, r.dsoWallet || r.dsoNumber);
            }
            if (info.role === 'DSO') return normalizeScopeWallet(r.dsoWallet || r.dsoNumber) === normalizeScopeWallet(info.dsoWallet);
            return false;
        }

        // Report ownership/type helpers.
        // IMPORTANT: DM -> DSS Visit Report means ONLY reports actually submitted
        // from a DSS login ID. A DSO report that merely contains dssName is NOT a DSS report.
        const DSS_LOGIN_IDS = {
            sohag: 'MOHOSIN HOSSAIN SOHAG',
            alamin: 'MD. ALAMIN',
            imran: 'MD. IMRAN HOSSAIN',
            rubel: 'MD. IMRAN HOSSAIN',
            shofiq: 'MD. SHOFIQ'
        };
        function isDssLoginUser(user){
            return Object.prototype.hasOwnProperty.call(DSS_LOGIN_IDS, String(user||'').trim().toLowerCase());
        }
        function dssLoginMatchesName(user, dssName){
            const expected=String(DSS_LOGIN_IDS[String(user||'').trim().toLowerCase()]||'').trim().toUpperCase();
            const actual=String(dssName||'').trim().toUpperCase();
            return !!expected && !!actual && (expected===actual || expected.includes(actual) || actual.includes(expected));
        }
        function getReportType(r) {
            const owner = String(r.user || '').trim().toLowerCase();
            if (owner === 'zahangir' || owner === 'dm-zahangir') return 'dm';
            if (isDssLoginUser(owner)) return 'dss';
            return 'other';
        }

        function setupReportTypeFilter() {
            const wrap = document.getElementById('report-type-wrap');
            const select = document.getElementById('filter-report-type');
            const dw = document.getElementById('filter-dso-wrap');
            const dssw = document.getElementById('filter-dss-wrap');
            const sw = document.getElementById('filter-search-wrap');
            const dtw = document.getElementById('filter-date-wrap');
            const mtw = document.getElementById('filter-month-wrap');
            if (!wrap) return;

            const role = getRoleInfo().role;
            const mode = visitReportMode;

            // DM / Admin:
            // DSS Visit Report = Date + DSS
            // DSO Visit Report = Date + DSS + DSO
            // Amar Visit Report = Date + Uddokta search
            // All Visit Report (Admin) = Date + DSS
            // Every Visit Report supports BOTH Date-wise and Month-wise filtering.
            // Month filters the selected month; Date can optionally narrow it to one exact day.
            if (dtw) dtw.classList.remove('hidden');
            if (mtw) mtw.classList.remove('hidden');
            if (sw) sw.classList.toggle('hidden', mode !== 'my');
            if (dssw) dssw.classList.toggle('hidden',
                !(mode === 'dss' || mode === 'dso' || mode === 'dso-wise' || (mode === 'all' && role === 'Admin'))
            );

            // DSO filter is visible ONLY in DSO Visit Report.
            if (dw) dw.classList.toggle('hidden', mode === 'dss' || !(mode === 'dso' || mode === 'dso-wise'));

            // Report Type selector is not needed in these role-specific Visit pages.
            if (wrap) wrap.classList.add('hidden');
            if (select) select.value = 'all';

            // A DSS user has one fixed DSS scope; no DSS selector for that user.
            if (role === 'DSS' && (mode === 'dso' || mode === 'dso-wise')) {
                if (dssw) dssw.classList.add('hidden');
            }
            if (role === 'DSS' && mode === 'dss') {
                if (dssw) dssw.classList.add('hidden');
            }
        }

        function canSeeUddokta(item) {
            const info = getRoleInfo();
            if (info.role === 'Admin' || info.role === 'DM') return true;

            const dsoWallet = normalizeScopeWallet(item && item[0]);
            const dssName = String((item && item[3]) || '').trim().toUpperCase();

            if (info.role === 'DSS') return false;

            if (info.role === 'DSO') {
                // DSO can ONLY see Uddokta records assigned to that logged-in DSO wallet.
                return !!dsoWallet && dsoWallet === normalizeScopeWallet(info.dsoWallet);
            }

            // Any ordinary/field user has no Uddokta access unless an explicit scope exists.
            return false;
        }

        // ============================================================
        // AUTHORITATIVE UDDOKTA MASTER / TOTAL COUNT
        // ============================================================
        // Total Uddokta NEVER comes from visit_reports. Every Uddokta Number
        // is normalized and counted once from the single master array.
        function countUniqueMasterUddokta(predicate) {
            // Always count from the current live master used by the UI.
            // This prevents temporary/incorrect ZERO counts while Firebase is syncing.
            const rows = Array.isArray(uddoktaDB) ? uddoktaDB : [];
            const seen = new Set();
            rows.forEach(item => {
                if (!Array.isArray(item)) return;
                if (predicate && !predicate(item)) return;
                const n = normalizeUddoktaNumber(item[1]);
                if (n) seen.add(n);
            });
            return seen.size;
        }
        function canonicalDssName(v) {
            return String(v || '').trim().toUpperCase().replace(/\s+/g, ' ');
        }
        function namesMatch(a, b) {
            const x = canonicalDssName(a), y = canonicalDssName(b);
            if (!x || !y) return false;
            if (x === y) return true;
            // Login/filter may use a short display name (Sohag/Alamin/etc.).
            const aliases = {
                'SOHAG':'MOHOSIN HOSSAIN SOHAG',
                'ALAMIN':'MD. ALAMIN',
                'IMRAN':'MD. IMRAN HOSSAIN',
                'RUBEL':'MD. IMRAN HOSSAIN',
                'SHOFIQ':'MD. SHOFIQ'
            };
            return (aliases[x] || x) === (aliases[y] || y);
        }
        function getMasterTotalCount() { return countUniqueMasterUddokta(); }
        function getReportMasterUddoktaCount() {
            const info = getRoleInfo();
            const mode = visitReportMode;
            const selectedDss = String((document.getElementById('filter-dss') || {}).value || '').trim();
            let selectedDso = normalizeScopeWallet((document.getElementById('filter-dso') || {}).value || '');

            // DSO Visit Report: Total Uddokta always follows the effective DSO/DSS selection.
            if (mode === 'dso' || mode === 'dso-wise') {
                if (info.role === 'DSO') selectedDso = normalizeScopeWallet(info.dsoWallet || currentUser || '');
                if (selectedDso) {
                    return countUniqueMasterUddokta(item => normalizeScopeWallet(item[0]) === selectedDso);
                }
                const effectiveDss = info.role === 'DSS' ? String(info.dssName || '').trim() : selectedDss;
                if (effectiveDss) {
                    const allowed = getAssignedDsoWalletsForDss(effectiveDss);
                    return countUniqueMasterUddokta(item => allowed.has(normalizeScopeWallet(item[0])));
                }
                return info.role === 'Admin' || info.role === 'DM' ? getMasterTotalCount() : getScopedTotalUddoktaCount();
            }

            // DSS report Total Uddokta = unique Uddokta assigned to that DSS in CURRENT master.
            if (info.role === 'DSS') return countUniqueMasterUddokta(item => namesMatch(item[3], info.dssName));
            if (mode === 'dss' && selectedDss) return countUniqueMasterUddokta(item => namesMatch(item[3], selectedDss));
            if ((info.role === 'Admin' || info.role === 'DM') && mode === 'dss' && !selectedDss) return getMasterTotalCount();
            return getScopedTotalUddoktaCount();
        }
                function getScopedTotalUddoktaCount() {
            const info = getRoleInfo();
            if (info.role === 'Admin' || info.role === 'DM') return getMasterTotalCount();
            if (info.role === 'DSS') return countUniqueMasterUddokta(item => namesMatch(item[3], info.dssName));
            if (info.role === 'DSO') {
                const wallet = normalizeScopeWallet(info.dsoWallet || currentUser || '');
                return countUniqueMasterUddokta(item => normalizeScopeWallet(item[0]) === wallet);
            }
            return countUniqueMasterUddokta(item => canSeeUddokta(item));
        }

        function savePasswords() {
            try { localStorage.removeItem('dm_app_passwords'); } catch (_) {}
        }

        // Opt-in local-only performance diagnostic. No credentials, IDs, network or storage.
        let dmsLoginTiming=null;
        function beginDmsLoginTiming(method){
            document.getElementById('dms-login-speed')?.remove();
            if(location.hash!=='#login-speed')return null;
            return {method,start:performance.now(),phases:[]};
        }
        function addDmsLoginTiming(timing,label,start){
            if(timing)timing.phases.push([label,Math.max(0,performance.now()-start)]);
        }
        function finishDmsLoginTiming(timing){
            if(!timing)return;
            const generation=appSessionGeneration;
            requestAnimationFrame(()=>requestAnimationFrame(()=>{
                if(!currentUser||generation!==appSessionGeneration)return;
                const total=performance.now()-timing.start;
                if(Number.isFinite(timing.uiStarted))addDmsLoginTiming(timing,'UI first frame',timing.uiStarted);
                const panel=document.createElement('aside');panel.id='dms-login-speed';panel.setAttribute('role','status');
                panel.style.cssText='position:fixed;bottom:12px;right:12px;z-index:20001;max-width:calc(100vw - 24px);padding:12px;border-radius:10px;background:#fff;color:#142338;box-shadow:0 2px 16px #0003;font:13px/1.6 system-ui';
                const heading=document.createElement('strong');heading.textContent=timing.method+' Login: '+(total/1000).toFixed(2)+' s';panel.appendChild(heading);
                for(const [label,ms] of timing.phases){const line=document.createElement('div');line.textContent=label+': '+(ms/1000).toFixed(2)+' s';panel.appendChild(line);}
                const note=document.createElement('div');note.textContent='Local measurement • includes device wait';panel.appendChild(note);
                const close=document.createElement('button');close.type='button';close.textContent='Close';close.addEventListener('click',()=>panel.remove());panel.appendChild(close);
                document.getElementById('dms-login-speed')?.remove();document.body.appendChild(panel);
            }));
        }
        const DMS_AUTH_SERVER='https://dms-attendance-login.zahangir-ithome.workers.dev';
        async function authServerRequest(path,input){
            if(['/login','/passkey/login/finish','/password','/admin/password'].includes(path)&&globalThis.DmsDeviceAdmin)
                input={...input,deviceSecret:globalThis.DmsDeviceAdmin.secret()};
            const loginPhase={'/login':'Password server','/passkey/login/start':'Fingerprint challenge','/passkey/login/finish':'Fingerprint server'}[path];
            const timing=loginPhase?dmsLoginTiming:null,started=timing?performance.now():0;
            const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
            // Use the safelisted media type only for the official DMS origin and
            // three login endpoints. The server still parses bounded JSON, checks
            // browser context and verifies all credentials. No cookies are sent.
            const fastLogin=location.origin==='https://zahangir141991-pn.github.io'&&['/login','/passkey/login/start','/passkey/login/finish'].includes(path);
            const send=async contentType=>{
                const response=await fetch(DMS_AUTH_SERVER+path,{method:'POST',mode:'cors',cache:'no-store',credentials:'omit',headers:{'Content-Type':contentType},body:JSON.stringify(input),signal:controller.signal});
                let data;try{data=await response.json();}catch(_){throw Error('Login server response invalid');}
                return {response,data};
            };
            try{
                let {response,data}=await send(fastLogin?'text/plain;charset=UTF-8':'application/json');
                // A legacy client or server may lack Fetch Metadata support. Only
                // the exact pre-auth format rejection can trigger the JSON fallback.
                if(fastLogin&&response.status===415&&data?.error==='JSON required')({response,data}=await send('application/json'));
                if(!response.ok){const error=Error(data?.error||'Login server unavailable');error.status=response.status;throw error;}return data;
            }finally{clearTimeout(timer);addDmsLoginTiming(timing,loginPhase,started);}
        }
        // Start downloading the integrity-checked DB library during verification.
        // No database instance, reads or listeners until authenticated startup.
        function prepareDmsDatabaseLibrary() {
            const connection=navigator.connection || navigator.mozConnection || navigator.webkitConnection;
            // Prioritize credential verification and token exchange over the optional DB download on slow mobile links.
            // Authenticated startup still loads the same integrity-checked library and listeners normally.
            const constrained=connection && (connection.saveData || ['slow-2g','2g','3g'].includes(connection.effectiveType) ||
                (Number.isFinite(connection.downlink) && connection.downlink < 1.5) ||
                (Number.isFinite(connection.rtt) && connection.rtt >= 300));
            if (window.firebase?.database || constrained) return;
            ensureFirebaseSdk({authOnly:true}).then(() => {
                if (!firebase.database && (loginInProgress || currentUser))
                    return loadRuntimeScript('firebase-database', firebaseSdkBase+'firebase-database-compat.js');
            }).catch(()=>{}); // normal post-login loader retries
        }
        async function signInDmsServer(user,password,options){
            return establishDmsFirebaseSession(user,authServerRequest('/login',{
                userId:user,password,deviceId:getDeviceId(),deviceLabel:getDeviceLabel(),
                userAgent:String(navigator.userAgent||'').slice(0,220)
            }),options);
        }
        let dmsAuthPreparation=null;
        function prepareDmsFirebaseSession(){
            // Warm the SDK and tab-only persistence before a credential is submitted.
            // A new logout always invalidates the warm preparation; failures can retry.
            const signOut=dmsSignOutPromise;
            if(dmsAuthPreparation?.signOut===signOut)return dmsAuthPreparation.promise;
            const job={signOut,promise:null};
            job.promise=(async()=>{
                await ensureFirebaseSdk({authOnly:true});
                await signOut;
                if(dmsSignOutPromise!==signOut)throw Error('Login session changed');
                await firebase.auth().setPersistence(firebase.auth.Auth.Persistence.SESSION);
                if(dmsSignOutPromise!==signOut)throw Error('Login session changed');
            })().catch(error=>{
                if(dmsAuthPreparation===job)dmsAuthPreparation=null;
                throw error;
            });
            dmsAuthPreparation=job;
            return job.promise;
        }
        async function establishDmsFirebaseSession(user,verification,{waitForDatabase=true,preparation}={}){
            prepareDmsDatabaseLibrary();
            const [result]=await Promise.all([verification,preparation ?? prepareDmsFirebaseSession()]);
            if(result.userId!==user||typeof result.token!=='string'||!result.token)throw Error('Login identity verification failed');
            const timing=typeof dmsLoginTiming==='undefined'?null:dmsLoginTiming,started=timing?performance.now():0;
            const [verified, services] = await Promise.allSettled([
                firebase.auth().signInWithCustomToken(result.token),
                waitForDatabase ? ensureFirebaseSdk() : undefined
            ]);
            if(timing)addDmsLoginTiming(timing,'Firebase session',started);
            if (verified.status === 'rejected') throw verified.reason;
            if (services.status === 'rejected') {
                await firebase.auth().signOut();
                throw services.reason;
            }
            const credential = verified.value;
            if(credential.user.uid!=='dms_'+user){await firebase.auth().signOut();throw Error('Login identity verification failed');}
            return result;
        }
        const pendingPrivateReads = new Map();
        async function securePrivateRead(path){
            const user=currentUser,generation=appSessionGeneration,auth=firebase.auth().currentUser;
            if(!user||!auth||auth.uid!=='dms_'+user)throw Error('Please sign in again');
            const key = generation + ':' + path;
            const pending = pendingPrivateReads.get(key);
            if (pending && pending.auth === auth) return pending.request;

            const read = {auth, request: null};
            read.request = (async () => {
                const result = await authServerRequest('/data',{idToken:await auth.getIdToken(),path});
                if(currentUser!==user||generation!==appSessionGeneration||firebase.auth().currentUser!==auth)throw Error('Login session changed');
                return result.data;
            })().finally(() => {
                if (pendingPrivateReads.get(key) === read) pendingPrivateReads.delete(key);
            });
            pendingPrivateReads.set(key, read);
            return read.request;
        }
        let dmsWriteSessionRenewal=null;
        async function renewDmsSessionForWrite(user,generation){
            if(!user||currentUser!==user||appSessionGeneration!==generation)throw Error('Login session changed');
            if(dmsWriteSessionRenewal?.user===user&&dmsWriteSessionRenewal.generation===generation)return dmsWriteSessionRenewal.promise;
            const account=firebase.auth().currentUser;
            if(!account||account.uid!=='dms_'+user)throw Error('Session শেষ হয়েছে। Logout করে আবার Login করুন।');
            const job={user,generation,promise:null};
            job.promise=(async()=>{
                // Refresh the verified Firebase token, never retain/replay a plaintext password.
                const token=await account.getIdTokenResult(true);
                if(currentUser!==user||appSessionGeneration!==generation||firebase.auth().currentUser!==account)throw Error('Login session changed');
                if(token.claims?.dmsAuthenticated!==true||token.claims?.dmsPasswordChangeRequired!==false)throw Error('আবার Login করুন।');
                return true;
            })().finally(()=>{if(dmsWriteSessionRenewal===job)dmsWriteSessionRenewal=null;});
            dmsWriteSessionRenewal=job;return job.promise;
        }
        async function retryDmsSessionWrite(task){
            const user=currentUser,generation=appSessionGeneration;
            try{return await task();}
            catch(error){
                if(![401,403].includes(Number(error?.status))||!user||currentUser!==user||appSessionGeneration!==generation)throw error;
                // One verified session renewal, never a permission bypass or network retry.
                await renewDmsSessionForWrite(user,generation);
                if(currentUser!==user||appSessionGeneration!==generation)throw Error('Login session changed');
                return task();
            }
        }
        async function authenticatedDatabaseUrl(raw,path=''){
            const url=new URL(raw);
            if(url.origin!==new URL(firebaseConfig.databaseURL).origin)throw Error('Unexpected database server');
            if(path==='dms_app_release'&&!currentUser)return url.href;
            const sessionUser=currentUser,generation=appSessionGeneration;
            const authUser=window.firebase&&typeof firebase.auth==='function'?firebase.auth().currentUser:null;
            if(!sessionUser||!authUser||authUser.uid!=='dms_'+sessionUser){const error=Error('Please sign in again');error.status=401;throw error;}
            const token=await authUser.getIdToken();
            if(!currentUser||currentUser!==sessionUser||generation!==appSessionGeneration)throw Error('Login session changed');
            url.searchParams.set('auth',token);return url.href;
        }
        async function hashPassword(value,userId=''){
            const bytes=new TextEncoder().encode('dms-v1|'+String(userId).toLowerCase()+'|'+String(value));
            const hash=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
        }
        // Only Admin may reset credentials; self-service changes go through the Worker.
        async function saveCloudAuth(userId,password,forceChange){
            if(currentUser!=='admin')throw Error('Admin permission required');
            const adminPassword=document.getElementById('admin-confirm-password')?.value||'';
            if(!adminPassword)throw Error('Enter your current Admin password in the confirmation field.');
            const result=await authServerRequest('/admin/password',{userId:'admin',password:adminPassword,targetUser:userId,newPassword:password,forceChange:!!forceChange});
            document.getElementById('admin-confirm-password').value='';return result;
        }

        // Browsers do not expose phone IMEI. A persistent random Device ID provides
        // privacy-safe multi-device login detection.
        const DEVICE_ID_KEY = 'dms_private_device_id_v1';
        let verifiedLoginAudit=null,loginTrackingState=null;
        let adminLoginRefreshTimer=null;
        let loginHeartbeatTimer = null, adminLoginSessionsRef = null, adminLoginAlertRef = null, registeredLoginUser = '';
        let memoryDeviceId='';
        function getDeviceId(){
            if(memoryDeviceId)return memoryDeviceId;
            try{const stored=localStorage.getItem(DEVICE_ID_KEY);if(stored){memoryDeviceId=stored;return stored;}}catch(_){}
            memoryDeviceId=(self.crypto&&crypto.randomUUID)?crypto.randomUUID():'dev-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12);
            try{localStorage.setItem(DEVICE_ID_KEY,memoryDeviceId);}catch(_){}
            return memoryDeviceId;
        }

        function getDeviceLabel(){const ua=String(navigator.userAgent||''),p=/Android/i.test(ua)?'Android':(/iPhone|iPad|iPod/i.test(ua)?'iPhone/iPad':(/Windows/i.test(ua)?'Windows':(/Macintosh|Mac OS/i.test(ua)?'Mac':(/Linux/i.test(ua)?'Linux':'Other')))),b=/Edg\//i.test(ua)?'Edge':(/OPR\//i.test(ua)?'Opera':(/Firefox\//i.test(ua)?'Firefox':(/CriOS|Chrome\//i.test(ua)?'Chrome':(/Safari\//i.test(ua)?'Safari':'Browser'))));return p+' · '+b;}
        function loginTimeText(ts=Date.now()){return new Date(Number(ts)||Date.now()).toLocaleString('en-GB',{timeZone:'Asia/Dhaka',hour12:true});}
        function stopLoginHeartbeat(){if(loginHeartbeatTimer)clearInterval(loginHeartbeatTimer);loginHeartbeatTimer=null;}
        let loginPresenceWrite=null;
        function updateLoginHeartbeat(){
            if(!db||!currentUser||registeredLoginUser!==String(currentUser))return Promise.resolve(false);
            const user=String(currentUser),generation=appSessionGeneration;
            if(loginPresenceWrite?.user===user&&loginPresenceWrite.generation===generation)return loginPresenceWrite.promise;
            const job={user,generation,promise:null};
            job.promise=firebaseRestWrite('user_login_sessions/'+user+'/'+getDeviceId(),JSON.stringify({lastSeen:firebase.database.ServerValue.TIMESTAMP,lastActiveTime:loginTimeText(),active:true}),'PATCH',null,12000)
                .then(()=>currentUser===user&&appSessionGeneration===generation)
                .catch(e=>{console.warn('Login heartbeat failed; retrying on next tick:',e);return false;})
                .finally(()=>{if(loginPresenceWrite===job)loginPresenceWrite=null;});
            loginPresenceWrite=job;return job.promise;
        }
        async function recordLoginSession(){
            if(!db||!currentUser||mustChangeDefaultPassword)return false;
            const userId=String(currentUser),deviceId=getDeviceId(),generation=appSessionGeneration;
            let state=loginTrackingState;
            if(!state||state.userId!==userId||state.generation!==generation){
                stopLoginHeartbeat();
                const audit=verifiedLoginAudit?.userId===userId&&verifiedLoginAudit.deviceId===deviceId?verifiedLoginAudit:null;
                const now=audit?.loginAt||Date.now(),root=db.ref('user_login_sessions/'+userId);
                state={userId,deviceId,generation,root,historyRef:audit?db.ref('user_login_history/'+audit.date+'/'+audit.eventKey):db.ref('user_login_history/'+getDhakaToday()).push(),sessionSaved:false,historySaved:!!audit||resumedDmsSession,alertChecked:false,promise:null,
                    session:{userId,deviceId,deviceLabel:getDeviceLabel(),userAgent:String(navigator.userAgent||'').slice(0,220),loginAt:audit?.loginAt||firebase.database.ServerValue.TIMESTAMP,loginTime:loginTimeText(now),lastSeen:firebase.database.ServerValue.TIMESTAMP,lastActiveTime:loginTimeText(now),active:true,loginEventId:audit?.eventKey||userId+'-'+deviceId+'-'+now,loginDate:audit?.date||getDhakaToday()}};
                loginTrackingState=state;
                // Start before optional reads/alerts; failed writes are retried without another Sign in.
                loginHeartbeatTimer=setInterval(()=>{if(loginTrackingState!==state)return;if(!state.sessionSaved||!state.historySaved)recordLoginSession();else updateLoginHeartbeat();},20000);
            }
            if(state.promise)return state.promise;
            const valid=()=>loginTrackingState===state&&currentUser===userId&&appSessionGeneration===generation;
            const task=(async()=>{
                try{
                    if(!state.sessionSaved){
                        await firebaseRestWrite('user_login_sessions/'+userId+'/'+deviceId,JSON.stringify(state.session),'PUT',null,12000);
                        if(!valid())return false;
                        state.sessionSaved=true;registeredLoginUser=userId;
                    }
                    if(!valid())return false;
                    updateLoginHeartbeat();
                    if(!state.historySaved){
                        await firebaseRestWrite('user_login_history/'+state.session.loginDate+'/'+state.historyRef.key,JSON.stringify(state.session),'PUT',null,12000);
                        if(!valid())return false;
                        state.historySaved=true;
                    }
                    if(userId==='admin'){startAdminLoginMonitoring();}
                    if(!state.alertChecked){
                        state.alertChecked=true;
                        // Duplicate-device notifications are optional and cannot stop tracking.
                        state.root.once('value').then(async snap=>{
                            if(!valid())return;
                            const otherIds=Object.entries(snap.val()||{}).filter(([id,r])=>id!==deviceId&&r?.active===true&&Date.now()-Number(r.lastSeen||0)<180000);
                            if(otherIds.length)await db.ref('admin_login_alerts').push().set({userId,deviceId,deviceLabel:state.session.deviceLabel,otherDeviceCount:otherIds.length,loginTime:state.session.loginTime,createdAt:firebase.database.ServerValue.TIMESTAMP,read:false,message:'একই User ID অন্য একটি Device ID থেকে login করেছে।'});
                        }).catch(e=>console.warn('Duplicate-login alert unavailable:',e));
                    }
                    return true;
                }catch(e){if(valid())console.warn('Login tracking will retry:',e);return false;}
            })();
            state.promise=task;
            try{return await task;}finally{if(state.promise===task)state.promise=null;}
        }
        function markCurrentLoginOffline(){window.DmsVisitFeedback?.stop();verifiedLoginAudit=null;loginTrackingState=null;loginPresenceWrite=null;if(adminLoginRefreshTimer)clearInterval(adminLoginRefreshTimer);adminLoginRefreshTimer=null;if(adminLoginSessionsRef){adminLoginSessionsRef.off();adminLoginSessionsRef=null;}if(adminLoginAlertRef){adminLoginAlertRef.off();adminLoginAlertRef=null;}kycPhotoViewToken++;kycPhotoCache.clear();if(loginHistoryRef){loginHistoryRef.off();loginHistoryRef=null;}loginLoadGeneration++;loginHistoryData={};loginSessionsData={};loginCurrentSessions={};stopLoginHeartbeat();if(db&&currentUser&&registeredLoginUser===String(currentUser))firebaseRestWrite('user_login_sessions/'+String(currentUser)+'/'+getDeviceId(),JSON.stringify({active:false,lastSeen:firebase.database.ServerValue.TIMESTAMP,lastActiveTime:loginTimeText()}),'PATCH',null,8000).catch(()=>{});registeredLoginUser='';}
        function renderAdminLoginInfo(data){if(String(currentUser)!=='admin')return;loginSessionsData=data||{};setupReportFilters('login');const body=document.getElementById('admin-login-info-body');if(!body)return;const rows=[];Object.keys(data||{}).forEach(userId=>Object.keys(data[userId]||{}).forEach(deviceId=>rows.push(Object.assign({userId,deviceId},data[userId][deviceId]||{}))));const date=document.getElementById('login-filter-date').value,dss=document.getElementById('login-filter-dss').value,dso=document.getElementById('login-filter-dso').value;
            const filtered=rows.filter(r=>(!date||dhakaDateOf(r.loginAt)===date)&&(!dss||loginDss(r.userId)===dss)&&(!dso||normalizeScopeWallet(r.userId)===dso));
            rows.length=0;rows.push(...filtered);rows.sort((a,b)=>Number(b.loginAt||0)-Number(a.loginAt||0));body.innerHTML=rows.length?rows.map(r=>{const age=Date.now()-Number(r.lastSeen||0),active=r.active===true&&Number(r.lastSeen)>0&&age>=-30000&&age<150000;return '<tr><td data-label="User ID">'+escapeMorningHtml(r.userId||'')+'</td><td data-label="Login Time">'+escapeMorningHtml(loginTimestampLabel(r.loginAt,r.loginTime))+'</td><td data-label="Last Active">'+escapeMorningHtml(loginTimestampLabel(r.lastSeen,r.lastActiveTime))+'</td><td data-label="Device ID"><span title="'+escapeMorningHtml(r.deviceId||'')+'">'+escapeMorningHtml(String(r.deviceId||'').slice(0,16))+(String(r.deviceId||'').length>16?'…':'')+'</span></td><td data-label="Device / Browser">'+escapeMorningHtml(r.deviceLabel||'Unknown')+'</td><td data-label="Status"><span class="status-badge">'+(r.passwordChangeRequired?'Password change required':active?'Online':'Offline')+'</span></td></tr>';}).join(''):'<tr><td colspan="6" class="empty-state">No login information found.</td></tr>';}
        let adminLoginLoadInFlight=null;
        function loadAdminLoginInfo(){
            if(String(currentUser)!=='admin')return Promise.resolve();
            const date=document.getElementById('login-filter-date')?.value||getDhakaToday();
            if(adminLoginLoadInFlight?.date===date&&adminLoginLoadInFlight.generation===appSessionGeneration)return adminLoginLoadInFlight.promise;
            const job={date,generation:appSessionGeneration,promise:null};job.promise=loadAdminLoginInfoOnce().finally(()=>{if(adminLoginLoadInFlight===job)adminLoginLoadInFlight=null;});
            adminLoginLoadInFlight=job;return job.promise;
        }
        async function loadAdminLoginInfoOnce(){
            if(String(currentUser)!=='admin')return;
            setupReportFilters('login');const dateInput=document.getElementById('login-filter-date');if(!dateInput.value)dateInput.value=getDhakaToday();const date=dateInput.value;
            const generation=++loginLoadGeneration;loginHistoryData={};renderLoginDay();
            const note=document.getElementById('login-history-note');note.textContent='';
            if(loginHistoryRef){loginHistoryRef.off();loginHistoryRef=null;}
            try{
                const [history,sessions]=await Promise.all([firebaseRestReadFresh('user_login_history/'+date),firebaseRestReadFresh('user_login_sessions')]);
                if(generation!==loginLoadGeneration)return;
                loginHistoryData=history||{};
                loginCurrentSessions=sessions||{};
                renderLoginDay();
                if(!Object.keys(loginHistoryData).length)note.textContent='আগের login ইতিহাস সংরক্ষিত ছিল না; পাওয়া সর্বশেষ login দেখানো হচ্ছে।';
            }catch(e){if(generation!==loginLoadGeneration)return;loginHistoryData={};note.textContent='Login history পড়া যায়নি। Database permission / connection পরীক্ষা করুন।';renderLoginDay();}
            if(db&&generation===loginLoadGeneration){
                startAdminLoginMonitoring();
            }
        }
        function openLoginInformation(){if(String(currentUser)!=='admin')return;switchTab('login-info');}
        async function loadAdminLatestLoginAlert(){if(!db||String(currentUser)!=='admin')return;try{const generation=appSessionGeneration,snap=await db.ref('admin_login_alerts').limitToLast(1).once('value');if(generation!==appSessionGeneration||String(currentUser)!=='admin')return;let latest=null;snap.forEach(c=>{latest=c.val()||{};});if(latest&&String(latest.userId||'')!=='admin'){const box=document.getElementById('admin-multi-device-alert');if(box){box.textContent='⚠️ '+String(latest.userId||'User')+' একাধিক active device থেকে login করেছে। সর্বশেষ: '+String(latest.deviceLabel||latest.deviceId||'Unknown')+' · '+String(latest.loginTime||'');box.style.display='block';}}}catch(e){}}
        function startAdminLoginMonitoring(){if(!db||String(currentUser)!=='admin')return;if(!adminLoginRefreshTimer)adminLoginRefreshTimer=setInterval(()=>{if(String(currentUser)==='admin'&&document.getElementById('view-login-info')?.classList.contains('active'))loadAdminLoginInfo();},30000);if(!adminLoginAlertRef){adminLoginAlertRef=db.ref('admin_login_alerts').limitToLast(1);const watched=adminLoginAlertRef;watched.once('value').then(initial=>{if(String(currentUser)!=='admin'||adminLoginAlertRef!==watched)return;let latest=0;initial.forEach(c=>{latest=Math.max(latest,Number((c.val()||{}).createdAt||0));});adminLoginAlertRef.on('child_added',snap=>{if(String(currentUser)!=='admin')return;const a=snap.val()||{};if(Number(a.createdAt||0)<=latest||String(a.userId||'')==='admin')return;const box=document.getElementById('admin-multi-device-alert'),msg='⚠️ '+String(a.userId||'User')+' অন্য device থেকে login করেছে। Device: '+String(a.deviceLabel||a.deviceId||'Unknown')+' · '+String(a.loginTime||'');if(box){box.textContent=msg;box.style.display='block';}alert(msg);});}).catch(()=>{});}}

        // Check the deployed Pages revision independently of Firebase and login.
        const deployedRevision = document.querySelector('meta[name="dms-build-revision"]')?.content;
        const releaseCheckInterval = 15000;
        const releaseRevisionPattern = /^[a-f0-9]{40}$/;
        const editedReleaseViews = new WeakSet();
        let lastReleaseCheck = -Infinity;
        let releaseCheckInProgress = false;
        let releaseReloadStarted = false;

        function rememberReleaseEdits(event) {
            const input = event.target;
            if (!event.isTrusted || !input.matches?.('input, textarea, select')) return;
            const view = input.closest('.page[id^="view-"]');
            if (view && (input.form || input.type === 'file' || view.matches('#view-login,#view-change-pass,#view-form,#view-kyc-collection'))) {
                editedReleaseViews.add(view);
            }
        }

        function canReloadForRelease() {
            if (document.hidden || !navigator.onLine || loginInProgress) return false;
            const activeView = currentUser
                ? document.querySelector('#main-app .page.active')
                : document.getElementById('view-login');
            return !activeView || !editedReleaseViews.has(activeView);
        }

        async function checkForHostedAppUpdate() {
            const now = Date.now();
            if (!releaseRevisionPattern.test(deployedRevision) || releaseCheckInProgress || releaseReloadStarted
                || now - lastReleaseCheck < releaseCheckInterval || !canReloadForRelease()) return;
            releaseCheckInProgress = true;
            lastReleaseCheck = now;
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 5000);
            try {
                const options = {cache:'no-store', signal:controller.signal};
                const response = await fetch(new URL('./release.json', location.href), options);
                if (!response.ok) return;
                const {revision} = await response.json();
                if (!releaseRevisionPattern.test(revision) || revision === deployedRevision) return;

                const url = new URL(location.href);
                url.searchParams.set('_apprefresh', revision);
                const page = await fetch(url, options);
                if (!page.ok) return;
                const html = await page.text();
                const servedRevision = html.match(/<meta name="dms-build-revision" content="([a-f0-9]{40})">/)?.[1];
                if (servedRevision !== revision || !canReloadForRelease()) return;
                releaseReloadStarted = true;
                location.replace(url.href);
            } catch (_) {
                // Retry when the app is visible and the connection is available.
            } finally {
                clearTimeout(timeout);
                releaseCheckInProgress = false;
            }
        }

        if (releaseRevisionPattern.test(deployedRevision)) {
            document.addEventListener('input', rememberReleaseEdits, true);
            document.addEventListener('change', rememberReleaseEdits, true);
            document.addEventListener('reset', event => {
                const view = event.target.closest('.page[id^="view-"]');
                if (view) editedReleaseViews.delete(view);
            });
            window.addEventListener('online', checkForHostedAppUpdate);
            window.addEventListener('focus', checkForHostedAppUpdate);
            document.addEventListener('visibilitychange', checkForHostedAppUpdate);
            window.addEventListener('load', checkForHostedAppUpdate, {once:true});
            setInterval(checkForHostedAppUpdate, releaseCheckInterval);
        }
        let liveUpdateToastTimer = null;
        function showLiveUpdateToast(message,type='success') {
            const toast = document.getElementById('live-update-toast');
            if (!toast) return;
            toast.textContent = String(message || 'নতুন data update হয়েছে ✓');toast.style.background=type==='error'?'#b91c1c':'#065f46';
            toast.classList.add('show');
            if (liveUpdateToastTimer) clearTimeout(liveUpdateToastTimer);
            liveUpdateToastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
        }

        const restReadsInFlight=new Map();
        function firebaseRestReadFresh(path,queryString=''){
            const key=String(currentUser||'public')+'|'+appSessionGeneration+'|'+path+'|'+queryString;
            if(restReadsInFlight.has(key))return restReadsInFlight.get(key);
            const task=fetchFirebaseRestFresh(path,queryString).finally(()=>restReadsInFlight.delete(key));
            restReadsInFlight.set(key,task);return task;
        }
        async function fetchFirebaseRestFresh(path, queryString = '') {
            if(DmsSecureData.isPrivate(path)){const params=new URLSearchParams(queryString.replace(/^\?/,'')),q={};for(const [key,value]of params){try{if(key==='orderBy')q.order=JSON.parse(value);if(key==='equalTo')q.equal=JSON.parse(value);if(key==='startAt')q.start=JSON.parse(value);if(key==='endAt')q.end=JSON.parse(value);if(key==='limitToLast')q.last=Number(value);if(key==='limitToFirst')q.first=Number(value);}catch(_){throw Error('Invalid data query');}}return DmsSecureData.select(await securePrivateRead(path),q);}
            const clean = String(path || '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
            const base = String(firebaseConfig.databaseURL || '').replace(/\/$/, '');
            const url = await authenticatedDatabaseUrl(`${base}/${clean}.json${queryString || '?timeout=12s'}`,path);
            const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = controller ? setTimeout(() => controller.abort(), 12000) : null;
            try {
                const response = await fetch(url, {
                    method:'GET', cache:'no-store', credentials:'omit',
                    signal:controller ? controller.signal : undefined
                });
                if (!response.ok) throw new Error(`Server read failed (${response.status})`);
                return await response.json();
            } finally { if (timer) clearTimeout(timer); }
        }

        async function firebaseValueOnce(path, queryBuilder) {
            try {
                const query = path === 'visit_reports' && typeof queryBuilder === 'function'
                    ? '?orderBy=%22timestamp%22&limitToLast=500' : '';
                return await firebaseRestReadFresh(path, query);
            } catch (restError) {
                if (!db) throw restError;
                const ref = typeof queryBuilder === 'function' ? queryBuilder(db.ref(path)) : db.ref(path);
                return Promise.race([
                    ref.once('value').then(snapshot => snapshot.val()),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Refresh timed out')), 8000))
                ]);
            }
        }

        function sameCloudVersion(raw, current) {
            return !!(raw && current && Array.isArray(current.rows) && current.rows.length &&
                Number(raw.uploadedAt || 0) === Number(current.uploadedAt || 0));
        }

        async function refreshVisiblePageDataFast(forceTargets=true) {
            if(!currentUser)return false;
            const refreshUser=currentUser,refreshGeneration=appSessionGeneration;
            const stillCurrent=()=>currentUser===refreshUser&&appSessionGeneration===refreshGeneration;
            const activeId = document.querySelector('#main-app .page.active')?.id || 'view-dashboard';
            if (activeId === 'view-morning-report' || activeId === 'view-morning-upload') {
                const raw = await firebaseValueOnce('morning_report_current');
                if(!stillCurrent())return false;
                const data = await resolveChunkedReport('morning', raw);
                if(!stillCurrent())return false;
                if (data?.headers && data?.rows) {
                    
                    applyMorningReportData(data, 'latest server');
                }
                return true;
            }
            if (activeId === 'view-afternoon-report' || activeId === 'view-afternoon-upload') {
                const loadReport = async (kind, apply) => {
                    const raw = await firebaseValueOnce(kind + '_report_current');
                    if(!stillCurrent())return false;
                    const data = await resolveChunkedReport(kind, raw);
                    if(!stillCurrent())return false;
                    if(data?.headers && data?.rows)apply(data, 'latest server');
                    return true;
                };
                const results=await Promise.all([
                    loadReport('afternoon', applyAfternoonReportData),
                    loadReport('morning', applyMorningReportData)
                ]);
                return stillCurrent()&&results.every(Boolean);
            }
            if (activeId === 'view-kyc-status' || activeId === 'view-kyc-collection') {
                return (await refreshKycSnapshot())&&stillCurrent();
            }
            if (activeId === 'view-dashboard' || activeId === 'view-daily') {
                const visits = (async () => {
                    const index=await firebaseValueOnce('visit_reports_index');
                    if(!stillCurrent())return null;
                    return index&&Object.keys(index).length?index:firebaseValueOnce('visit_reports',ref=>ref.orderByChild('timestamp').limitToLast(500));
                })();
                const targets = activeId==='view-dashboard' ? (forceTargets?window.DmsTargets?.load():window.DmsTargets?.loadCached())?.catch(err => {
                    console.warn('Dashboard target refresh failed:', err);return false;
                }) : undefined;
                const data = await visits;
                if(currentUser!==refreshUser||appSessionGeneration!==refreshGeneration)return false;
                applyLightReportSnapshot(data || {});
                if (activeId === 'view-daily') {
                    firebaseValueOnce('dss_dso_assignments_common').then(data => {
                        if (stillCurrent()&&data) applyCommonDssDsoAssignments(data);
                    }).catch(() => {});
                    Promise.resolve().then(() => stillCurrent()&&ensureReportModeData(visitReportMode)).catch(() => {});
                    renderReports();
                } else {
                    updateDashboard(false);
                    return (await targets)!==false&&stillCurrent();
                }
                return stillCurrent();
            }
            if (activeId === 'view-device-approval') return currentUser==='admin' && (await window.DmsDeviceAdmin?.open())===true;
            if (activeId === 'view-form' || activeId === 'view-admin' || activeId === 'view-assignment-upload') {
                const meta = await firebaseValueOnce(UDDOKTA_MASTER_META_PATH);
                if(!stillCurrent())return false;
                const localVersion = Number(remoteMasterAuthorityMeta?.updatedAt || 0);
                const cloudVersion = Number(meta?.updatedAt || 0);
                if (!uddoktaDB.length || !localVersion || cloudVersion !== localVersion) {
                    const master = await firebaseValueOnce('uddokta_master');
                    if(!stillCurrent())return false;
                    if (master) acceptFirebaseMasterIfAuthoritative(master);
                }
                if (meta) remoteMasterAuthorityMeta = meta;
                return true;
            }
            return true;
        }

        let loginServerSyncPromise = null;
        let serverUpdatePollTimer = null;
        let serverUpdatePollJob = null;
        let lastServerUpdateSignature = '';
        function stopServerUpdatePolling() {
            if (serverUpdatePollTimer) clearTimeout(serverUpdatePollTimer);
            serverUpdatePollTimer = null; serverUpdatePollJob = null;
        }
        async function pollServerUpdateSignal() {
            if (!currentUser || !document.body?.classList.contains('app-logged-in')) { stopServerUpdatePolling(); return; }
            if (document.hidden || serverUpdatePollJob) return;
            if (serverUpdatePollTimer) clearTimeout(serverUpdatePollTimer);
            serverUpdatePollTimer = null;
            const job = {generation: appSessionGeneration};
            serverUpdatePollJob = job;
            const active = () => serverUpdatePollJob === job && job.generation === appSessionGeneration;
            try {
                const signal = await firebaseRestReadFresh('dms_live_update_signal');
                if (!active()) return;
                handleDmsUpdateSignal(signal);
            } catch (e) { console.warn('Background update check skipped:', e); }
            finally {
                if (active()) {
                    serverUpdatePollJob = null;
                    if (!document.hidden && currentUser && document.body?.classList.contains('app-logged-in')) serverUpdatePollTimer = setTimeout(pollServerUpdateSignal, liveUpdateSignalReady ? 60000 : 15000);
                }
            }
        }
        function startServerUpdatePolling() {
            stopServerUpdatePolling();
            serverUpdatePollTimer = setTimeout(pollServerUpdateSignal, 1000);
        }
        async function refreshAllDataFromServerOnLogin() {
            // Always bootstrap from authenticated server snapshots, even if realtime listeners were attached.
            // A listener registration alone does not prove an initial dataset was delivered.
            if (!currentUser || !document.body?.classList.contains('app-logged-in')) return false;
            if (loginServerSyncPromise?.generation===appSessionGeneration) return loginServerSyncPromise.promise;

            const bootstrapUser=currentUser,bootstrapGeneration=appSessionGeneration;
            const bootstrapCurrent=()=>currentUser===bootstrapUser&&appSessionGeneration===bootstrapGeneration;
            // Dashboard totals use the scoped target endpoint and visit/master snapshots.
            // Full Excel rows are loaded by the page-scoped listeners only when a report opens.
            const visitsTask = firebaseRestReadFresh('visit_reports_index').then(async data => {
                if (!data || !Object.keys(data).length) data = await firebaseRestReadFresh('visit_reports', '?orderBy=%22timestamp%22&limitToLast=500');
                if(bootstrapCurrent())applyLightReportSnapshot(data || {});
            });
            const masterTask = Promise.all([
                firebaseRestReadFresh(UDDOKTA_MASTER_META_PATH), firebaseRestReadFresh('uddokta_master')
            ]).then(([meta, master]) => {
                if(!bootstrapCurrent())return;
                if (meta) remoteMasterAuthorityMeta = meta;
                if (master) acceptFirebaseMasterIfAuthoritative(master);
            });
            const assignmentTask = firebaseRestReadFresh('dss_dso_assignments_common').then(data => {
                if(!bootstrapCurrent())return;
                if (data) applyCommonDssDsoAssignments(data);
            });
            // KYC is loaded when its page opens; do not download the entire collection at login.

            const bootstrap = {generation:bootstrapGeneration,promise:null};
            bootstrap.promise = Promise.allSettled([
                visitsTask, masterTask, assignmentTask
            ]).then(results => {
                if(!bootstrapCurrent())return false;
                const successCount = results.filter(x => x.status === 'fulfilled').length;
                if (!successCount) throw new Error('No server dataset could be refreshed');
                return true;
            }).finally(() => { if(loginServerSyncPromise===bootstrap)loginServerSyncPromise=null; });
            loginServerSyncPromise=bootstrap;
            return bootstrap.promise;
        }

        async function refreshAppToLatest() {
            const button = document.getElementById('sidebar-app-refresh');
            if (button) { button.disabled = true; button.innerHTML = '⏳ <span>Refreshing Data...</span>'; }
            try {
                // REST reads bypass Firebase/browser/localStorage caches. The SDK
                // reconnects in parallel so realtime listeners remain active.
                ensureFirebaseSdk().catch(() => {});
                const updated=await refreshVisiblePageDataFast(true);
                if(!updated)throw Error('Refresh incomplete');
                showAlert('বর্তমান পেজের data সফলভাবে update হয়েছে।', 'success');
                closeMobileNav();
            } catch (e) {
                showAlert('Data update হয়নি। Internet connection check করুন।', 'error');
            } finally {
                if (button) { button.disabled = false; button.innerHTML = '🔄 <span>Refresh Data</span>'; }
            }
        }

        let loginInProgress = false;
        let mustChangeDefaultPassword = false;
        let resumedDmsSession = false;
        function applyPasswordChangeRequirement() {
            const notice = document.getElementById('default-password-notice');
            const cancel = document.getElementById('change-password-cancel');
            updateDmsPasskeyControls();
            if (notice) notice.style.display = mustChangeDefaultPassword ? 'block' : 'none';
            if (cancel) cancel.style.display = mustChangeDefaultPassword ? 'none' : '';
        }
        function animateAuthDoor(button) {
            if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
            const icon = button?.querySelector('.dms-door-icon');
            if (!icon) return;
            const anchor = icon.getBoundingClientRect();
            if (!anchor.width || !anchor.height) return;

            // Keep the decoration at the button's position while the next page appears.
            document.querySelector('.dms-door-motion')?.remove();
            const scene = document.createElement('span');
            scene.className = 'dms-door-motion';
            scene.setAttribute('aria-hidden', 'true');
            scene.style.top = anchor.top + 'px';
            scene.style.left = anchor.right + 'px';
            const runner = document.createElement('span');
            runner.className = 'dms-door-runner';
            runner.textContent = '🏃';
            scene.append(runner, icon.cloneNode(true));
            document.body.appendChild(scene);
            setTimeout(() => scene.remove(), 1300);
        }

        const supportsDmsPasskeys=()=>window.isSecureContext&&typeof window.PublicKeyCredential==='function';
        function updateDmsPasskeyControls(){
            const loginButton=document.getElementById('dms-passkey-login');
            const settings=document.getElementById('dms-passkey-settings');
            if(loginButton)loginButton.hidden=!supportsDmsPasskeys();
            if(settings)settings.hidden=!supportsDmsPasskeys()||!currentUser||mustChangeDefaultPassword;
        }

        async function signInWithDmsPasskey(event){
            if(!event.isTrusted||!supportsDmsPasskeys()||loginInProgress||currentUser)return;
            const button=event.currentTarget;
            const user=normalizeLoginUserId(document.getElementById('login-user')?.value||'');
            if(!user){showLoginAlert('আগে User ID দিন।','error');return;}
            loginInProgress=true;
            dmsLoginTiming=beginDmsLoginTiming('Fingerprint');
            const passwordButton=document.getElementById('login-button');
            button.disabled=true;
            if(passwordButton)passwordButton.disabled=true;
            try{
                const preparation=prepareDmsFirebaseSession();
                // Start SDK/persistence setup alongside the server challenge, not after it.
                preparation.catch(() => {});
                const [{startAuthentication},{options}]=await Promise.all([
                    import('./assets/dms-passkey-browser.mjs?build='+encodeURIComponent(deployedRevision||'')),
                    authServerRequest('/passkey/login/start',{userId:user})
                ]);
                const biometricStarted=dmsLoginTiming?performance.now():0;
                const biometricResponse=startAuthentication({optionsJSON:options});
                const response=await biometricResponse;
                addDmsLoginTiming(dmsLoginTiming,'Fingerprint device',biometricStarted);
                const result=await establishDmsFirebaseSession(user,authServerRequest('/passkey/login/finish',{
                    userId:user,response,deviceId:getDeviceId(),deviceLabel:getDeviceLabel(),
                    userAgent:String(navigator.userAgent||'').slice(0,220)
                }),{waitForDatabase:false,preparation});
                if(dmsLoginTiming)dmsLoginTiming.uiStarted=performance.now();
                enterDmsSession(user,result.forceChange===true,result.loginAudit||null,undefined,{deferStartup:true});
                finishDmsLoginTiming(dmsLoginTiming);
            }catch(error){
                showLoginAlert(error.name==='NotAllowedError'?'Passkey সাইন-ইন বাতিল হয়েছে।':error.message,'error');
            }finally{
                dmsLoginTiming=null;loginInProgress=false;
                if(passwordButton)passwordButton.disabled=false;
                button.disabled=false;
            }
        }

        async function registerDmsPasskey(event){
            if(!event.isTrusted||!supportsDmsPasskeys()||!currentUser||mustChangeDefaultPassword)return;
            const button=event.currentTarget,input=document.getElementById('dms-passkey-password');
            const status=document.getElementById('dms-passkey-status');
            const password=input.value;
            if(!password){status.textContent='বর্তমান পাসওয়ার্ড দিন।';return;}
            const user=currentUser,generation=appSessionGeneration,account=firebase.auth().currentUser;
            const current=()=>currentUser===user&&appSessionGeneration===generation&&firebase.auth().currentUser===account;
            if(account?.uid!=='dms_'+user)return;
            button.disabled=true;
            status.textContent='Passkey যাচাই হচ্ছে…';
            try{
                const {startRegistration}=await import('./assets/dms-passkey-browser.mjs?build='+encodeURIComponent(deployedRevision||''));
                if(!current())return;
                const {options}=await authServerRequest('/passkey/register/start',{idToken:await account.getIdToken(),password});
                input.value='';
                if(!current())return;
                const response=await startRegistration({optionsJSON:options});
                if(!current())return;
                await authServerRequest('/passkey/register/finish',{idToken:await account.getIdToken(),response});
                if(current())status.textContent='Passkey চালু হয়েছে।';
            }catch(error){
                if(current())status.textContent=error.name==='NotAllowedError'?'Passkey সেটআপ বাতিল হয়েছে।':error.message;
            }finally{
                if(current())input.value='';
                button.disabled=false;
            }
        }

        async function login(confirmed = false, activationEvent = null) {
            const signInButton = document.getElementById('login-button');
            if (confirmed !== true || !activationEvent || activationEvent.isTrusted !== true || activationEvent.type !== 'click' || activationEvent.currentTarget !== signInButton) return false;
            if (loginInProgress) return false;
            const userEl = document.getElementById('login-user');
            const passEl = document.getElementById('login-pass');
            const loginAlert = document.getElementById('login-alert');
            const loginLabel = document.getElementById('login-button-label');
            const loginButton = document.getElementById('login-button') || document.querySelector('#view-login button[onclick="login(true)"]');

            const rawUser = userEl ? userEl.value : '';
            const user = normalizeLoginUserId(rawUser);
            const pass = passEl ? String(passEl.value || '') : '';
            if(!user||!pass){showLoginAlert('User ID এবং Password দিন।','error');return false;}
            if(!fixedUserIds.includes(user)&&!/^013325178(?:0[1-9]|[1-9]\d)$/.test(user)){showLoginAlert('অনুমোদিত User ID দিন।','error');return false;}
            loginInProgress = true;
            dmsLoginTiming=beginDmsLoginTiming('Password');
            if(loginButton){loginButton.disabled=true;if(loginLabel)loginLabel.textContent='Checking...';}

            try{
            let cloudAuth;
            // Begin the network request immediately; decorative layout never blocks it.
            requestAnimationFrame(()=>{if(loginInProgress&&!currentUser)animateAuthDoor(loginButton);});
            try{cloudAuth=await signInDmsServer(user,pass,{waitForDatabase:false});}catch(e){showLoginAlert(e.name==='AbortError'?'Login server সময়মতো উত্তর দেয়নি। আবার চেষ্টা করুন।':e.message,'error');return false;}
            savePasswords();
            if(passEl)passEl.value='';


            if(dmsLoginTiming)dmsLoginTiming.uiStarted=performance.now();
            enterDmsSession(user,cloudAuth?.forceChange===true||isWeakDmsPassword(pass),cloudAuth?.loginAudit||null,undefined,{deferStartup:true});
            finishDmsLoginTiming(dmsLoginTiming);
            return false;
            }catch(error){showLoginAlert('Login সম্পন্ন হয়নি। আবার চেষ্টা করুন।','error');console.warn('Login failed:',error);return false;}
            finally{dmsLoginTiming=null;loginInProgress=false;if(loginButton){loginButton.disabled=false;if(loginLabel)loginLabel.textContent='Login';}}
        }

        function enterDmsSession(user,forceChange,audit,deadline,{deferStartup=false}={}){
            appSessionGeneration++;
            currentUser=user;
            resumedDmsSession=deadline!==undefined;
            mustChangeDefaultPassword=forceChange;
            verifiedLoginAudit=audit;
            window.DmsTheme?.signIn(user);
            startDmsIdleLogout(deadline);
            syncReportUploadClock();
            const loginAlert=document.getElementById('login-alert');
            const loginLabel=document.getElementById('login-button-label');
            clearRuntimeDataCaches();
            document.body.classList.add('app-logged-in');
            setTimeout(()=>recordLoginSession(),0);
            if (loginAlert) {
                loginAlert.innerText = '';
                loginAlert.style.display = 'none';
                loginAlert.className = 'alert';
            }
            if (loginLabel) loginLabel.textContent = 'Login';

            const loginView = document.getElementById('view-login');
            const mainApp = document.getElementById('main-app');
            const userBar = document.getElementById('user-info-bar');
            const appNav = document.getElementById('app-nav');
            if (loginView) {
                // Remove the no-JavaScript mobile fail-safe before switching to the app.
                loginView.style.removeProperty('display');
                loginView.style.removeProperty('visibility');
                loginView.style.removeProperty('opacity');
                loginView.classList.remove('login-visible','active');
                loginView.classList.add('hidden');
            }
            if (mainApp) { mainApp.classList.remove('hidden'); mainApp.classList.add('app-visible'); }
            if (userBar) { userBar.classList.remove('hidden'); userBar.classList.add('user-visible'); }
            if (appNav) { appNav.classList.remove('hidden'); appNav.classList.add('nav-visible'); }


            {
                const roleInfo = getRoleInfo();
                const dsoUserId = roleInfo.role === 'DSO' ? String(roleInfo.dsoWallet || '').slice(-3) : '';
                const displayName = roleInfo.role === 'Admin' ? 'ADMIN' :
                    (roleInfo.role === 'DM' ? 'DM - ZAHANGIR' :
                    (roleInfo.role === 'DSS' ? 'DSS - ' + (user==='rubel'?'RUBEL':String(roleInfo.dssName || user).toUpperCase()) :
                    (roleInfo.role === 'DSO' ? 'DSO - ' + dsoUserId : user.toUpperCase())));
                const headerNameEl = document.getElementById('header-user-name');
                const topUserId = roleInfo.role === 'DSO' ? dsoUserId : String(user || '').toUpperCase();
                if (headerNameEl) headerNameEl.textContent = displayName;
                const nameEl = document.getElementById('current-user-name');
                const roleEl = document.getElementById('current-user-role');
                const idEl = document.getElementById('current-user-id');
                const sidebarNameEl = document.getElementById('sidebar-user-name');
                if (nameEl) nameEl.textContent = displayName;
                if (roleEl) roleEl.textContent = roleInfo.role;
                if (idEl) idEl.textContent = user;
                if (sidebarNameEl) sidebarNameEl.textContent = displayName;

                const adminNav = document.getElementById('nav-admin');
                if (adminNav) adminNav.classList.toggle('hidden', user !== 'admin');
                document.getElementById('nav-device-approval')?.classList.toggle('hidden', user !== 'admin');
                const loginInfoNav = document.getElementById('nav-login-info');
                if (loginInfoNav) loginInfoNav.classList.toggle('hidden', user !== 'admin');
                const noticeNav = document.getElementById('nav-notices');
                if (noticeNav) noticeNav.classList.toggle('hidden', !['Admin','DM','DSS','DSO'].includes(roleInfo.role));
                updateVisitMenuForRole();
                updateMorningMenuAccess();

                // Give the verified passkey session a paint before processing report caches.
                const startupGeneration=appSessionGeneration;
                const initializeDashboard=()=>{
                    if(startupGeneration!==appSessionGeneration||currentUser!==user)return;
                    try { setupReportTypeFilter(); } catch (e) {}
                    try { renderNotices(); } catch (e) {}
                    try { initApp(); } catch (e) {
                        console.error('App initialization error after login:', e);
                    }
                };
                if(deferStartup)requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(initializeDashboard,0)));
                else initializeDashboard();
                if (!mustChangeDefaultPassword) {
                    const generation = appSessionGeneration;
                    const sync = () => {
                        if (generation !== appSessionGeneration) return;
                        refreshAllDataFromServerOnLogin().catch(err => {
                            console.warn('Login server sync failed; realtime fallback remains active:', err);
                        });
                    };
                    requestAnimationFrame(() => setTimeout(sync, 0));
                }
                // Start network/data libraries only after the app shell is visible.
                setTimeout(()=>{
                    if(startupGeneration===appSessionGeneration&&currentUser===user)loadPostLoginLibraries();
                },0);
                if(!mustChangeDefaultPassword)startServerUpdatePolling();
                try {
                    applyPasswordChangeRequirement();
                    if (mustChangeDefaultPassword) {
                        switchTab('change-pass');
                        setTimeout(() => { alert('Default Password পরিবর্তন করা বাধ্যতামূলক।'); document.getElementById('old-password')?.focus(); }, 100);
                    } else switchTab('dashboard');
                } catch (e) {}
                setTimeout(() => { try { updateVisitSubmitState(); } catch (e) {} }, 300);
            }
        }

        async function resumeDmsSession(){
            let saved;
            try{saved=JSON.parse(sessionStorage.getItem(DMS_TAB_SESSION_KEY)||'null');}catch(_){}
            if(!saved||loginInProgress||currentUser){
                delete document.documentElement.dataset.dmsRestoring;
                return;
            }
            const button=document.getElementById('login-button');
            loginInProgress=true;
            if(button)button.disabled=true;
            let auth;
            try{
                await ensureFirebaseSdk({authOnly:true});
                auth=firebase.auth();
                const account=await new Promise((resolve,reject)=>{
                    const unsubscribe=auth.onAuthStateChanged(user=>{unsubscribe();resolve(user);},error=>{unsubscribe();reject(error);});
                });
                if(!account||account.uid!=='dms_'+saved.user||!isDmsTabSessionActive(saved,Date.now()))throw Error('No active tab session');
                const {claims}=await account.getIdTokenResult(true);
                if(claims.dmsAuthenticated!==true||claims.dmsUserId!==saved.user)throw Error('Invalid session identity');
                if(!isDmsTabSessionActive(saved,Date.now()))throw Error('Expired tab session');
                // Identity, claims and expiry are already verified; load database after first paint.
                enterDmsSession(saved.user,saved.forceChange===true||claims.dmsPasswordChangeRequired!==false,null,saved.deadline,{deferStartup:true});
            }catch(error){
                if(currentUser)logout();
                else {
                    clearDmsTabSession();
                    if(auth)await auth.signOut().catch(()=>{});
                }
            }finally{
                delete document.documentElement.dataset.dmsRestoring;
                loginInProgress=false;
                if(button)button.disabled=false;
            }
        }

        function clearVisitFormForNewVisit() {
            const form = document.getElementById('visit-form');
            if (form) form.reset();

            // Clear all programmatically populated visit fields as well.
            ['search-input','dso-number','uddokta-number','uddokta-name','dss-name',
             'feedback','festoon-status','banner-status','file-status','gps-location',
             'gps-location-name'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.value = '';
            });

            const results = document.getElementById('search-results');
            if (results) { results.innerHTML = ''; results.style.display = 'none'; }

            capturedPhotoData = null;
            stopCamera();
            const preview = document.getElementById('photo-preview');
            const video = document.getElementById('camera-video');
            const capture = document.getElementById('btn-capture');
            const recapture = document.getElementById('btn-recapture');
            if (preview) { preview.src = ''; preview.style.display = 'none'; }
            if (video) video.style.display = 'block';
            if (capture) { capture.classList.remove('hidden'); capture.innerText = '📷 Start Camera'; }
            if (recapture) recapture.classList.add('hidden');

            setTodayDate();
            visitSubmitValidationAttempted = false;
            updateVisitSubmitState();
        }

        function refreshNewVisitForm() {
            // Manual refresh icon clears the current New Visit fields only.
            clearVisitFormForNewVisit();
            const alertBox = document.getElementById('alert-box');
            if (alertBox) { alertBox.innerText = ''; alertBox.style.display = 'none'; alertBox.className = 'alert'; }
            // Prepare a fresh location automatically for the cleared form.
            setTimeout(() => { try { fetchGPS(false); } catch (e) {} }, 100);
        }

function clearPrivateSessionData(){
 document.getElementById('dms-login-speed')?.remove();dmsLoginTiming=null;
 window.DmsDeviceAdmin?.clear();window.clearMtdDegrowthReport?.();
 window.clearDssReportSummary?.();
 privateDataStorage.clear();purgePersistentPrivateData();
 uddoktaDB=[];authoritativeUddoktaDB=[];reportsData=[];kycRecords=[];
 kycSnapshotLoaded=false;kycSnapshotBusy=false;kycSnapshotError='';kycSnapshotJob=null;
 dssDsoAssignmentIndex.clear();commonDssDsoAssignmentsLoaded=false;remoteMasterAuthorityMeta=null;
 fullMorningReport=null;fullAfternoonReport=null;currentMorningReport={headers:[],rows:[]};currentAfternoonReport={headers:[],rows:[]};
 pendingReportCache.clear();writtenReportCache.clear();resolvedChunkReports.clear();legacyVisitSnapshot=null;morningPriorSnapshot=null;
 window.visitNotices={};window.userUpdateNotices={};
 for(const id of ['morning-report-body','afternoon-report-body','kyc-status-body','reports-table-body','visit-details-content','kyc-summary']){const el=document.getElementById(id);if(el)el.replaceChildren();}
 document.querySelectorAll('#main-app input:not([type=hidden]),#main-app textarea').forEach(el=>{if(el.type==='checkbox'||el.type==='radio')el.checked=false;else el.value='';});
}
        const DMS_IDLE_LIMIT_MS = 10 * 60 * 1000;
        const dmsActivityEvents = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'touchmove', 'input'];
        const DMS_TAB_SESSION_KEY='dms_tab_session';
        let dmsIdleDeadline = null;
        let dmsLastSessionWrite=0;
        let dmsIdleTimer;

        function isDmsTabSessionActive(session,now){
            return typeof session.user==='string'&&Number.isFinite(session.deadline)&&session.deadline>now&&session.deadline-now<=DMS_IDLE_LIMIT_MS;
        }

        function clearDmsTabSession(){
            try{sessionStorage.removeItem(DMS_TAB_SESSION_KEY);}catch(_){}
        }

        function persistDmsTabSession(){
            try{
                sessionStorage.setItem(DMS_TAB_SESSION_KEY,JSON.stringify({user:currentUser,deadline:dmsIdleDeadline,forceChange:mustChangeDefaultPassword}));
                dmsLastSessionWrite=Date.now();
            }catch(_){}
        }

        function stopDmsIdleLogout() {
            clearTimeout(dmsIdleTimer);
            dmsIdleDeadline = null;
        }

        function checkDmsIdleLogout() {
            if (!currentUser || dmsIdleDeadline === null) return;
            clearTimeout(dmsIdleTimer);
            const remaining = dmsIdleDeadline - Date.now();
            if (remaining > 0) {
                dmsIdleTimer = setTimeout(checkDmsIdleLogout, remaining);
                return;
            }
            logout();
        }

        function startDmsIdleLogout(deadline=Date.now()+DMS_IDLE_LIMIT_MS) {
            dmsIdleDeadline = deadline;
            persistDmsTabSession();
            checkDmsIdleLogout();
        }

        function recordDmsActivity(event) {
            if (!event.isTrusted || !currentUser || dmsIdleDeadline === null) return;
            if (Date.now() >= dmsIdleDeadline) checkDmsIdleLogout();
            else {
                const now=Date.now();
                dmsIdleDeadline=now+DMS_IDLE_LIMIT_MS;
                if(now-dmsLastSessionWrite>=1000)persistDmsTabSession();
            }
        }

        function bindDmsActivity(target) {
            for (const type of dmsActivityEvents) {
                target.addEventListener(type, recordDmsActivity, {capture:true, passive:true});
            }
        }

        bindDmsActivity(document);
        document.addEventListener('visibilitychange', checkDmsIdleLogout);
        window.addEventListener('pageshow', checkDmsIdleLogout);
        window.addEventListener('pagehide',()=>{if(currentUser&&dmsIdleDeadline>Date.now())persistDmsTabSession();});
        window.addEventListener('focus', checkDmsIdleLogout);

        function logout() {
            document.querySelector('.dms-door-motion')?.remove();
            stopDmsIdleLogout();
            clearDmsTabSession();
            resumedDmsSession=false;
            closeDmsAttendance();
            appSessionGeneration++;kycPhotoViewToken++;visitPhotoMemoryCache.clear();kycPhotoRequests.clear();kycAttemptTokens.clear();closeVisitDetails();stopKycShopCamera();clearKycForm();resetSessionFilters();
            closeMobileNav();
            stopServerUpdatePolling();
            markCurrentLoginOffline();
            lastServerUpdateSignature = '';
            currentUser = null;window.DmsTheme?.signOut();stopPrivateFirebaseSubscriptions();clearPrivateSessionData();syncReportUploadClock();
            mustChangeDefaultPassword = false;
            initializedLoginUser = '';
            document.body.classList.remove('app-logged-in');
            const updatePopup=document.getElementById('app-update-popup');
            if(updatePopup?.classList.contains('show')){
                updatePopup.classList.remove('show');
                document.documentElement.style.removeProperty('overflow');
            }

            // Reset the login screen so a previous failed-login alert
            // never appears automatically after logout.
            const loginAlert = document.getElementById('login-alert');
            if (loginAlert) {
                loginAlert.innerText = '';
                loginAlert.style.display = 'none';
                loginAlert.className = 'alert';
            }

            const lv = document.getElementById('view-login');
            const ma = document.getElementById('main-app');
            const ub = document.getElementById('user-info-bar');
            const an = document.getElementById('app-nav');
            if (lv) { lv.classList.remove('hidden'); lv.classList.add('login-visible','active'); }
            if (ma) { ma.classList.add('hidden'); ma.classList.remove('app-visible'); }
            if (ub) { ub.classList.add('hidden'); ub.classList.remove('user-visible'); }
            if (an) { an.classList.add('hidden'); an.classList.remove('nav-visible'); }
            const headerNameEl = document.getElementById('header-user-name');
            if (headerNameEl) headerNameEl.innerText = '';
            const loginPass = document.getElementById('login-pass');
            loginPass.value = ''; loginPass.type = 'password';
            // Prepare the next tab-only session while the person enters credentials.
            // prepareDmsFirebaseSession waits for the current sign-out to finish.
            prepareDmsFirebaseSession().catch(() => {});
            // Show login instantly. Non-visible cleanup runs after the browser paints.
            const logoutGeneration=appSessionGeneration;
            const cleanup = () => {
                if(logoutGeneration!==appSessionGeneration||currentUser)return;
                try { clearVisitFormForNewVisit(); } catch (e) { console.warn('Visit form reset on logout skipped:', e); }
            };
            if ('requestIdleCallback' in window) requestIdleCallback(cleanup, {timeout:500});
            else setTimeout(cleanup, 0);
        }

        function isWeakDmsPassword(value) {
            if (typeof value !== 'string') return true;
            const password = value.trim().toLowerCase();
            return password.length < 8 || /^[0-9০-৯]+$/.test(password) ||
                /^(.)\1+$/.test(password) ||
                /^(?:password|qwerty|letmein|admin|welcome|changeme|abcd|abcdef|abc)(?:[0-9]+)?[!@#$]*$/.test(password);
        }

        function isWeakNewDmsPassword(value) {
            return isWeakDmsPassword(value) || value.trim().length < 12 || value.length > 256;
        }

        async function changePassword() {
            const oldInput = document.getElementById('old-password');
            const newInput = document.getElementById('new-password');
            const confirmInput = document.getElementById('confirm-new-password');
            const oldPass = oldInput ? oldInput.value : '';
            const newPass = newInput ? newInput.value.trim() : '';
            const confirmPass = confirmInput ? confirmInput.value.trim() : '';
            if(!currentUser||!oldPass){alert('Old Password দিন।');return;}
            if(isWeakNewDmsPassword(newPass)){alert('কমপক্ষে ১২ অক্ষরের পাসওয়ার্ড দিন। শুধু সংখ্যা বা প্রচলিত দুর্বল পাসওয়ার্ড ব্যবহার করা যাবে না।');return;}
            if(newPass===oldPass){alert('New Password আলাদা হতে হবে।');return;}
            if(newPass!==confirmPass){alert('New Password এবং Confirm Password মিলছে না।');return;}
            const user=currentUser,generation=appSessionGeneration;
            try{await authServerRequest('/password',{userId:user,password:oldPass,newPassword:newPass});}
            catch(e){
                if(currentUser===user&&appSessionGeneration===generation)alert(e.message||'Password পরিবর্তন হয়নি।');
                return;
            }
            if(currentUser!==user||appSessionGeneration!==generation)return;
            logout();
            alert('Password পরিবর্তন হয়েছে। নতুন Password দিয়ে Login করুন।');
        }

        async function adminChangePassword() {
            if (String(currentUser || '').toLowerCase() !== 'admin') {
                alert('Only Admin can change another user password.');
                return;
            }

            const select = document.getElementById('admin-password-user');
            const passInput = document.getElementById('admin-new-password');
            const status = document.getElementById('admin-password-status');
            const targetUser = select ? select.value : '';
            const newPass = passInput ? passInput.value.trim() : '';

            if (!targetUser || targetUser === 'admin') {
                alert('Please select a user.');
                return;
            }
            if (isWeakNewDmsPassword(newPass)) {
                alert('Use at least 12 characters. Numeric-only and common passwords are not allowed.');
                return;
            }

            const label = select.options[select.selectedIndex]?.text || targetUser;
            if (!confirm('Reset the password for '+label+' (User ID: '+targetUser+')?')) return;
            try{await saveCloudAuth(targetUser,newPass,false);}catch(e){alert(e.message||'Password update failed.');return;}
            if (status) {
                status.innerText = `Password changed successfully for ${label}.`;
                status.style.color = '#15803d';
            }
            passInput.value = '';
            alert(`Password for ${label} has been changed successfully.`);
        }

        function openChangePassModal() { switchTab('change-pass'); }

        // ----------------------------------------------------
        // ADMIN: EXCEL UDDOKTA MASTER DATA UPDATE
        // ----------------------------------------------------
        function normalizeExcelHeader(value) {
            return String(value ?? '').trim().toLowerCase().replace(/[\s_\-\/\\().:]+/g, '');
        }

        function excelCell(row, aliases) {
            const keys = Object.keys(row || {});
            const wanted = aliases.map(normalizeExcelHeader);
            for (const key of keys) {
                if (wanted.includes(normalizeExcelHeader(key))) return row[key];
            }
            return '';
        }

        function normalizeDsoWallet(value) {
            let v = String(value ?? '').trim();
            if (!v) return '';
            v = v.replace(/\.0+$/, '');
            const digits = v.replace(/\D/g, '');
            if (/^8(?:0[1-9]|[1-9]\d)$/.test(digits)) {
                return '13325178' + String(Number(digits) - 800).padStart(2, '0');
            }
            if (/^013325178(?:0[1-9]|[1-9]\d)$/.test(digits)) return digits.slice(1);
            if (/^13325178(?:0[1-9]|[1-9]\d)$/.test(digits)) return digits;
            return v;
        }

        function normalizeExcelNumber(value) {
            let v = String(value ?? '').trim();
            if (!v) return '';
            v = v.replace(/\.0+$/, '').replace(/[\s-]/g, '');
            const bn='০১২৩৪৫৬৭৮৯', en='0123456789';
            v=v.replace(/[০-৯]/g, ch => en[bn.indexOf(ch)]);
            return v;
        }

        function parseUddoktaExcelRows(rows) {
            const result = [];
            const seen = new Set();
            (rows || []).forEach(row => {
                const dso = normalizeDsoWallet(excelCell(row, ['DSO Number','DSO','DSO Wallet','DSO Wallet Number','ডিএসও','ডিএসও নম্বর','ডিএসও ওয়ালেট']));
                const number = normalizeExcelNumber(excelCell(row, ['Uddokta Number','Uddokta No','Uddokta Mobile','Agent Number','Number','উদ্যোক্তা নম্বর','উদ্যোক্তা নাম্বার','উদ্যোক্তা মোবাইল']));
                const name = String(excelCell(row, ['Uddokta Name','Agent Name','Name','উদ্যোক্তা নাম','উদ্যোক্তা নামঃ'])).trim();
                const dss = String(excelCell(row, ['DSS Name','DSS','DSS Name/Code','ডিএসএস','ডিএসএস নাম'])).trim();
                if (!number || !/\d{4,}$/.test(number)) return;
                if (seen.has(number)) return;
                seen.add(number);
                result.push([dso, number, name, dss]);
            });
            return result;
        }

        async function previewUddoktaExcel(input) {
            const status = document.getElementById('uddokta-excel-status');
            const preview = document.getElementById('excel-upload-preview');
            const btn = document.getElementById('btn-upload-uddokta-excel');
            pendingUddoktaExcelRows = [];
            if (btn) btn.disabled = true;
            if (!input || !input.files || !input.files[0]) {
                if (preview) preview.classList.add('hidden');
                if (status) status.innerText = '';
                return;
            }
            const file = input.files[0];
            if (status) status.innerText = 'Loading Excel reader...';
            try { await ensureXlsxSdk(); }
            catch (err) { if (status) status.innerText = 'Excel reader could not load. Check your internet connection.'; return; }
            const reader = new FileReader();
            reader.onload = function(e) {
                try {
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type:'array', cellDates:false });
                    const sheetName = workbook.SheetNames[0];
                    const sheet = workbook.Sheets[sheetName];
                    const rows = XLSX.utils.sheet_to_json(sheet, { defval:'', raw:false });
                    pendingUddoktaExcelRows = parseUddoktaExcelRows(rows);
                    if (preview) {
                        preview.classList.remove('hidden');
                        preview.innerHTML = '<b>Sheet:</b> ' + String(sheetName).replace(/</g,'&lt;') + ' &nbsp; | &nbsp; <b>Rows found:</b> ' + rows.length + ' &nbsp; | &nbsp; <b>Valid Uddokta:</b> ' + pendingUddoktaExcelRows.length;
                    }
                    if (status) status.innerText = pendingUddoktaExcelRows.length ? 'Ready to upload. This Excel file will completely replace the previous Uddokta master data.' : 'No valid Uddokta rows found. Please check the Excel headers/data.';
                    if (btn) btn.disabled = pendingUddoktaExcelRows.length === 0;
                } catch (err) {
                    if (preview) preview.classList.add('hidden');
                    if (status) status.innerText = 'Could not read Excel file: ' + err.message;
                }
            };
            reader.onerror = function(){ if(status) status.innerText='Could not read the selected file.'; };
            reader.readAsArrayBuffer(file);
        }

        async function uploadUddoktaExcel() {
            if (currentUser !== 'admin') { alert('Only Admin can update Uddokta information.'); return; }
            if (!pendingUddoktaExcelRows.length) { alert('Please select a valid Excel file first.'); return; }
            const btn = document.getElementById('btn-upload-uddokta-excel');
            const status = document.getElementById('uddokta-excel-status');
            btn.disabled = true;
            btn.innerText = 'Uploading...';
            beginUploadProgress('Uddokta Master Upload');
            try {
                // REPLACE MODE: the newly uploaded Excel file becomes the complete Uddokta master.
                // Previous Uddokta information is fully cleared from the master and replaced.
                const replacement = [];
                const seen = new Set();
                pendingUddoktaExcelRows.forEach(item => {
                    const n = normalizeExcelNumber(item[1]);
                    if (!n || seen.has(n)) return;
                    seen.add(n);
                    replacement.push([
                        String(item[0] || '').trim(),
                        n,
                        String(item[2] || '').trim(),
                        String(item[3] || '').trim()
                    ]);
                });

                if (!replacement.length) {
                    throw new Error('The new Excel file contains no valid Uddokta information. Previous data was not changed.');
                }

                const masterObj = {};
                replacement.forEach(item => {
                    masterObj[encodeURIComponent(item[1])] = {
                        dsoWallet: item[0],
                        uddoktaNumber: item[1],
                        uddoktaName: item[2],
                        dssName: item[3]
                    };
                });

                if (!db) throw new Error('Firebase is not connected. Please check internet/Firebase access.');
                const authorityMeta = {source:'excel',version:APP_CACHE_VERSION,uniqueCount:replacement.length,updatedAt:Date.now()};

                // One atomic root update replaces the old master and metadata together.
                // This removes three extra network round-trips from the previous flow.
                const masterUpdates={};
                masterUpdates['uddokta_master']=masterObj;
                masterUpdates[UDDOKTA_MASTER_META_PATH]=authorityMeta;
                if(uploadProgressTimer)clearInterval(uploadProgressTimer);uploadProgressTimer=null;
                const masterBody=JSON.stringify(masterUpdates);
                await firebaseRestWrite('',masterBody,'PATCH',(loaded,total)=>{
                    const ratio=total?loaded/total:loaded/Math.max(1,masterBody.length);
                    paintUploadProgress(Math.min(98,5+Math.round(ratio*93)),'Uddokta Master Upload');
                });
                await firebaseRestWrite('dms_live_update_signal',JSON.stringify({type:'uddokta_master',revision:Date.now()}),'PUT');
                paintUploadProgress(99,'Final data confirmation...');
                const verifiedRows=replacement;

                authoritativeUddoktaDB = verifiedRows.slice();
                uddoktaMasterSynced = true;
                try { privateDataStorage.setItem(UDDOKTA_MASTER_META_KEY, JSON.stringify(authorityMeta)); } catch(e) {}
                saveUddoktaCache(verifiedRows);
                uddoktaDB = verifiedRows;
                renderReports();
                try { updateDashboard(); } catch (e) {}
                if (status) status.innerText = `Update successful — ${verifiedRows.length} unique Uddokta records verified in Firebase. Previous master was fully deleted.`;
                completeUploadProgress('Uddokta Master uploaded successfully');
            } catch (err) {
                if (status) status.innerText = 'Upload failed: ' + err.message;
                failUploadProgress('Uddokta Master upload failed');
                alert('Excel upload failed: ' + err.message);
            } finally {
                btn.disabled = true;
                btn.innerText = '📤 Upload & Update';
            }
        }

        async function downloadUddoktaExcel() {
            if (currentUser !== 'admin') { alert('Only Admin can download Uddokta information.'); return; }
            try { await ensureXlsxSdk(); }
            catch (err) { alert('Excel download library could not load. Check your internet connection.'); return; }
            const data = uddoktaDB.map(item => ({
                'DSO Number': item[0] || '',
                'Uddokta Number': item[1] || '',
                'Uddokta Name': item[2] || '',
                'DSS Name': item[3] || ''
            }));
            const ws = XLSX.utils.json_to_sheet(data);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Uddokta');
            XLSX.writeFile(wb, 'uddokta_information.xlsx');
        }

        function loadLocalUddoktaMaster() {
            // Cache is instant. The compressed built-in fallback is intentionally
            // decoded after login so it never delays the login screen on mobile.
            uddoktaDB = [];
            authoritativeUddoktaDB = [];
            uddoktaMasterSynced = false;
            try {
                const saved = JSON.parse(privateDataStorage.getItem(UDDOKTA_CACHE_KEY) || 'null');
                if (Array.isArray(saved) && saved.length) {
                    uddoktaDB = saved;
                    authoritativeUddoktaDB = saved.slice();
                    rebuildDssDsoAssignmentIndex(uddoktaDB);
                    uddoktaMasterSynced = true;
                }
            } catch(e) {}
        }

        // Performance index: avoids scanning the full Uddokta master for every report row.
        let dssDsoAssignmentIndex = new Map();
        let commonDssDsoAssignmentsLoaded = false;
        function configuredDsoWallets(){
            const ids=new Set(Array.from({length:47},(_,i)=>String(801+i)));
            for(const wallets of dssDsoAssignmentIndex.values())for(const id of wallets)if(normalizeScopeWallet(id))ids.add(normalizeScopeWallet(id));
            return Array.from(ids).sort((a,b)=>Number(a)-Number(b));
        }
        function refreshConfiguredPasswordUsers(){
            if(currentUser!=='admin')return;
            for(const id of ['admin-password-user','reset-user-select']){
                const group=document.getElementById(id)?.querySelector('optgroup[label="DSO"]');
                if(!group)continue;
                const known=new Set(Array.from(group.options,o=>o.value));
                for(const wallet of configuredDsoWallets()){const user='01332517'+wallet;if(known.has(user))continue;
                    const opt=document.createElement('option');opt.value=user;opt.textContent='DSO - '+wallet;group.append(opt);}
            }
        }
        function rebuildDssDsoAssignmentIndex(rows) {
            if (commonDssDsoAssignmentsLoaded) return;
            const next = new Map();
            (Array.isArray(rows) ? rows : []).forEach(item => {
                const dss = resolveDssName(item && item[3]);
                const dso = normalizeScopeWallet(item && item[0]);
                if (!dss || !dso) return;
                if (!next.has(dss)) next.set(dss, new Set());
                next.get(dss).add(dso);
            });
            dssDsoAssignmentIndex = next;rescopeExcelReports();
        }
        function applyCommonDssDsoAssignments(data) {
            const values=Array.isArray(data)?data:Object.values(data||{}),next=new Map();
            values.forEach(item=>{const dss=resolveDssName(item&&item.dss),dso=normalizeScopeWallet(item&&item.dso);if(!dss||!dso)return;if(!next.has(dss))next.set(dss,new Set());next.get(dss).add(dso);});
            if(!next.size)return false;
            commonDssDsoAssignmentsLoaded=true;dssDsoAssignmentIndex=next;rescopeExcelReports();refreshConfiguredPasswordUsers();
            try{privateDataStorage.setItem('dss_dso_assignments_common',JSON.stringify(values));}catch(e){}
            return true;
        }
        function listenCommonDssDsoAssignments(){
            try{const cached=JSON.parse(privateDataStorage.getItem('dss_dso_assignments_common')||'null');if(cached)applyCommonDssDsoAssignments(cached);}catch(e){}
            if(!db)return;
            db.ref('dss_dso_assignments_common').on('value',snap=>{if(applyCommonDssDsoAssignments(snap.val())){try{populateDsoFilter();populateMorningFilters();populateAfternoonFilters();renderMorningReport();renderAfternoonReport();renderKycStatus();if(currentUser==='admin')renderLoginDay();}catch(e){}}},err=>console.warn('Assignment sync error:',err));
        }

        let remoteMasterAuthorityMeta = null;
        let embeddedMasterFallbackTimer = null;
        let initializedLoginUser = '';
        function scheduleEmbeddedMasterFallback(delay) {
            if (uddoktaDB.length || embeddedMasterFallbackTimer) return;
            embeddedMasterFallbackTimer = setTimeout(() => {
                embeddedMasterFallbackTimer = null;
                useEmbeddedMasterFallback();
            }, Math.max(0, Number(delay) || 0));
        }
        function readMasterAuthorityMeta() {
            if (remoteMasterAuthorityMeta) return remoteMasterAuthorityMeta;
            try { return JSON.parse(privateDataStorage.getItem(UDDOKTA_MASTER_META_KEY) || 'null'); } catch(e) { return null; }
        }
        function normalizeMasterRows(data) {
            const unique=[], seen=new Set();
            Object.keys(data || {}).forEach(k => {
                const x=data[k] || {};
                const n=normalizeUddoktaNumber(x.uddoktaNumber || '');
                if(!n || seen.has(n)) return;
                seen.add(n);
                unique.push([String(x.dsoWallet||''),n,String(x.uddoktaName||''),String(x.dssName||'')]);
            });
            return unique;
        }
        function useMasterRows(rows) {
            if (embeddedMasterFallbackTimer) {
                clearTimeout(embeddedMasterFallbackTimer);
                embeddedMasterFallbackTimer = null;
            }
            authoritativeUddoktaDB = Array.isArray(rows) ? rows.slice() : [];
            uddoktaDB = authoritativeUddoktaDB.slice();
            if(window.renderPerformance&&document.getElementById('view-monthly-performance')?.classList.contains('active'))window.renderPerformance();
            rebuildDssDsoAssignmentIndex(uddoktaDB);
            uddoktaMasterSynced = true;
            saveUddoktaCache(uddoktaDB);
            if (document.getElementById('view-daily')?.classList.contains('active')) scheduleRenderReports();
            updateDashboard(false);
        }
        function useEmbeddedMasterFallback() {
            // Never blank the app when Firebase master is temporarily unavailable/empty.
            if (Array.isArray(uddoktaDB) && uddoktaDB.length) return;
            if (Array.isArray(EMBEDDED_UDDOKTA_DB) && EMBEDDED_UDDOKTA_DB.length) {
                if (!uddoktaDB.length) useMasterRows(EMBEDDED_UDDOKTA_DB);
                return;
            }
            ensureEmbeddedMasterLoaded().then(rows => {
                if (rows.length && !uddoktaDB.length) useMasterRows(rows);
            });
        }
        function acceptFirebaseMasterIfAuthoritative(data) {
            if(!currentUser)return;
            // Realtime Firebase master is the live source. Do not show ZERO merely because
            // old/missing authority metadata does not exactly match the current row count.
            if(!data) { useEmbeddedMasterFallback(); return; }
            const rows=normalizeMasterRows(data);
            if(rows.length) useMasterRows(rows);
            else useEmbeddedMasterFallback();
        }
        function listenUddoktaMaster() {
            if (!db) return;
            // Authority metadata is also stored in Firebase, so the correct Excel master
            // is shared by every browser/user instead of relying on per-browser localStorage.
            db.ref(UDDOKTA_MASTER_META_PATH).on('value', metaSnap => {
                remoteMasterAuthorityMeta = metaSnap.val() || null;
            }, err => console.warn('Uddokta master metadata sync error:',err));
            // One realtime master listener is enough; avoids downloading the whole master twice.
            db.ref('uddokta_master').on('value', snapshot => acceptFirebaseMasterIfAuthoritative(snapshot.val()), err => console.warn('Uddokta realtime sync error:',err));
        }
        function forceRealtimeRefresh() {
            if(!db) return;
            Promise.all([db.ref('uddokta_master').once('value'), db.ref(UDDOKTA_MASTER_META_PATH).once('value')]).then(([snap,metaSnap])=>{
                remoteMasterAuthorityMeta = metaSnap.val() || null;
                acceptFirebaseMasterIfAuthoritative(snap.val());
            }).catch(()=>{});
        }

        // Reconnect and tab-focus refresh: realtime listener remains active,
        // while these events immediately reconcile any stale browser state.
        // Realtime listeners already resync after reconnect/focus. Avoid duplicate full-master downloads here.
        window.addEventListener('online', () => { try { refreshAllLiveData(true); } catch (_) {} });
        window.addEventListener('online', () => { try { checkForHostedAppUpdate(true); } catch (_) {} });
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                try { checkForHostedAppUpdate(true); } catch (_) {}
                if (document.body?.classList.contains('app-logged-in')) {
                    try { updateLoginHeartbeat(); } catch (_) {}
                    try { db?.refreshVisibleScopedReads?.(); refreshAllLiveData(); } catch (_) {}
                    try { pollServerUpdateSignal(); } catch (_) {}
                }
            }
        });


        function initApp() {
            if(!currentUser||mustChangeDefaultPassword)return;
            const isNewLoginSession = initializedLoginUser !== currentUser;
            if (isNewLoginSession) {
                initializedLoginUser = currentUser || '';
                loadLocalUddoktaMaster();
                setTodayDate();
                updateVisitSubmitState();
                // Fresh devices first get a chance to receive Firebase data. Expensive
                // gzip/JSON fallback decoding runs only if no data arrives within 5s.
                if (!uddoktaDB.length) scheduleEmbeddedMasterFallback(5000);
                populateDsoFilter();
                const todayEl = document.getElementById('today-date-card');
                if (todayEl) todayEl.innerText = new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
                const searchInput = document.getElementById('search-input');
                if (searchInput) setupUddoktaSearch();
            }

            // Prevent duplicate realtime listeners if login/init is triggered again.
            if (!firebaseListenersStarted && db) {
                firebaseListenersStarted = true;
                loadFastReportsCache();
            listenFirebaseData();
                listenUddoktaMaster();
                listenCommonDssDsoAssignments();
                listenNotices();
                listenUserUpdateNotices();
            }

            // Paint cache/index first, then reconcile the logged-in user's own report data.
            if (isNewLoginSession || (db && !lastLiveRefreshAt)) setTimeout(() => {
                try { if(document.getElementById('view-daily')?.classList.contains('active'))ensureReportModeData(visitReportMode).catch(()=>{}); } catch(e) {}
                try { refreshAllLiveData(true); } catch(e) {}
            }, 0);
        }

        function setTodayDate() {
            const dateEl = document.getElementById('visit-date');
            if (dateEl) dateEl.value = getDhakaToday();
        }

        function normalizeUddoktaNumber(value) {
            const bn = '০১২৩৪৫৬৭৮৯';
            const en = '0123456789';

            return String(value ?? '')
                .trim()
                .split('')
                .map(ch => {
                    const i = bn.indexOf(ch);
                    return i >= 0 ? en[i] : ch;
                })
                .join('')
                .replace(/[^0-9]/g, '');
        }


        function getVisibleUddoktaMaster() {
            return (Array.isArray(uddoktaDB) ? uddoktaDB : []).filter(canSeeUddokta);
        }

        function handleUddoktaSearch(e) {
            const raw = e.target.value || '';
            const query = normalizeUddoktaNumber(raw);
            const resultsBox = document.getElementById('search-results');

            resultsBox.innerHTML = '';
            resultsBox.style.display = 'none';

            // Search starts from 4 digits.
            // Supports last 4, last 6, or the complete Uddokta Number.
            if (query.length < 4) return;

            const matches = getVisibleUddoktaMaster().filter(item => {
                // IMPORTANT:
                // item[0] = DSO Wallet
                // item[1] = Uddokta Number
                const uddoktaNo = normalizeUddoktaNumber(item[1]);
                if (!uddoktaNo) return false;

                // Full number
                if (query === uddoktaNo) return true;

                // Last 4 / last 6 / any valid suffix
                return query.length < uddoktaNo.length && uddoktaNo.endsWith(query);
            });

            // If the user typed the full Uddokta number, auto-select the matching
            // record so DSO/Uddokta/DSS fields are populated without requiring a click.
            if (matches.length === 1) {
                const exactNo = normalizeUddoktaNumber(matches[0][1]);
                if (query === exactNo) {
                    selectUddokta(matches[0]);
                    updateVisitSubmitState();
                    return;
                }
            }

            matches.slice(0, 12).forEach(item => {
                const div = document.createElement('div');
                div.className = 'search-item';

                const dsoWallet = item[0] ?? '';
                const uddoktaNo = item[1] ?? '';
                const uddoktaName = item[2] ?? '';
                const dssName = item[3] ?? '';

                div.innerHTML =
                    `<strong>${uddoktaNo}</strong> - ${uddoktaName}` +
                    `<small style="display:block;color:#64748b;margin-top:3px;">DSO: ${dsoWallet}${dssName ? ' | ' + dssName : ''}</small>`;

                div.onclick = () => selectUddokta(item);
                resultsBox.appendChild(div);
            });

            if (matches.length) {
                resultsBox.style.display = 'block';
            }
        }

        function selectUddokta(item) {
            if (!canSeeUddokta(item)) {
                showAlert('This Uddokta is not assigned to your login ID.', 'error');
                return;
            }
            // Excel order:
            // [DSO Wallet, Uddokta Number, Uddokta Name, DSS Name]
            document.getElementById('uddokta-number').value = String(item[1] ?? '');
            document.getElementById('dso-number').value = String(item[0] ?? '');
            document.getElementById('uddokta-name').value = String(item[2] ?? '');
            document.getElementById('dss-name').value = String(item[3] || 'N/A');

            document.getElementById('search-input').value = String(item[1] ?? '');
            document.getElementById('search-results').style.display = 'none';
            updateVisitSubmitState();
        }

        function setupUddoktaSearch() {
            const input = document.getElementById('search-input');
            if (!input) return;

            // Prevent duplicate event listeners if initApp() runs more than once.
            input.oninput = handleUddoktaSearch;
            input.onkeyup = handleUddoktaSearch;

            input.addEventListener('paste', () => {
                setTimeout(() => {
                    handleUddoktaSearch({ target: input });
                }, 0);
            });
        }

        document.addEventListener('click', function(e) {
            const input = document.getElementById('search-input');
            const box = document.getElementById('search-results');

            if (input && box && !input.contains(e.target) && !box.contains(e.target)) {
                box.style.display = 'none';
            }
        });

        document.addEventListener('visibilitychange', function() {
            if (document.hidden) stopCamera();
        });

        window.addEventListener('beforeunload', stopCamera);

        async function initCamera() {
            const video = document.getElementById('camera-video');
            if (!video || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { showAlert('Camera is not supported in this browser.', 'error'); return false; }
            stopCamera();
            try {
                let stream;
                try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: currentCameraFacing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); }
                catch(e) { stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); }
                video.srcObject = stream;
                video.style.display = 'block';
                await video.play().catch(()=>{});
                video.style.setProperty('transform','none','important');
                video.style.removeProperty('rotate');
                document.getElementById('btn-capture').innerText = '🤳 Capture Selfie';
                return true;
            } catch (err) {
                showAlert('Camera permission is required. Please allow camera access and try again.', 'error');
                return false;
            }
        }

        async function switchCamera() {
            // Camera switch works only after the camera has been started.
            const video = document.getElementById('camera-video');
            if (!video) return;
            if (!video.srcObject) {
                showAlert('First press Start Camera, then use the 🔄 icon to switch camera.', 'error');
                return;
            }
            currentCameraFacing = currentCameraFacing === 'user' ? 'environment' : 'user';
            const ok = await initCamera();
            if (!ok) {
                // Restore previous direction if the requested camera is unavailable.
                currentCameraFacing = currentCameraFacing === 'user' ? 'environment' : 'user';
            }
        }

        function stopCamera() {
            const video = document.getElementById('camera-video');
            if (video && video.srcObject) {
                video.srcObject.getTracks().forEach(track => track.stop());
                video.srcObject = null;
            }
        }

        let visitSubmitValidationAttempted = false;
        let visitSubmitInFlight = false;

        function getVisitFieldValidity() {
            const checks = [
                ['visit-date'], ['dso-number'], ['uddokta-number'],
                ['uddokta-name'], ['feedback'], ['festoon-status'],
                ['banner-status'], ['file-status'], ['gps-location-name'], ['gps-location']
            ];
            const invalid = [];
            checks.forEach(([id]) => {
                const el = document.getElementById(id);
                const value = el ? String(el.value || '').trim() : '';
                if (!el || !value || (id==='gps-location-name' && value==='Getting location...')) invalid.push(id);
            });
            // Location is mandatory for every visit.
            return { invalidFields:[...new Set(invalid)], selfieMissing:!capturedPhotoData };
        }

        function isVisitFormComplete() {
            const state = getVisitFieldValidity();
            return state.invalidFields.length === 0 && !state.selfieMissing;
        }

        function updateVisitSubmitState() {
            const btn = document.getElementById('btn-submit');
            const state = getVisitFieldValidity();
            const fieldIds = [
                'visit-date','search-input','dso-number','uddokta-number','uddokta-name','dss-name',
                'feedback','festoon-status','banner-status','file-status','gps-location-name'
            ];
            // Do not show red outlines while the user is filling the form.
            // Validation highlighting starts only after Submit is clicked.
            fieldIds.forEach(id => {
                const el = document.getElementById(id);
                if (el) el.classList.toggle('submit-invalid', visitSubmitValidationAttempted && state.invalidFields.includes(id));
            });
            const cameraBox = document.querySelector('.camera-box');
            if (cameraBox) cameraBox.classList.toggle('submit-invalid', visitSubmitValidationAttempted && state.selfieMissing);
            if (btn) {
                btn.hidden = false;
                btn.removeAttribute('hidden');
                btn.style.setProperty('display','block','important');
                btn.style.setProperty('visibility','visible','important');
                btn.style.setProperty('width','100%','important');
                btn.style.setProperty('min-height','52px','important');
                const complete = state.invalidFields.length === 0 && !state.selfieMissing;
                btn.disabled = visitSubmitInFlight || !complete;
                btn.innerText = visitSubmitInFlight ? 'Submitting...' : 'Submit';
                btn.style.opacity = btn.disabled ? '0.55' : '1';
                btn.style.cursor = btn.disabled ? 'not-allowed' : 'pointer';
                btn.title = complete ? 'Submit' : 'সব প্রয়োজনীয় তথ্য, Selfie ও GPS পূরণ করুন';
                btn.setAttribute('aria-disabled', String(btn.disabled));
            }
            return state;
        }

        function focusFirstInvalidVisitField(state) {
            if (!state) state = getVisitFieldValidity();
            let target = null;
            if (state.invalidFields && state.invalidFields.length) {
                target = document.getElementById(state.invalidFields[0]);
            } else if (state.selfieMissing) {
                target = document.querySelector('.camera-box');
            }
            if (!target) return;
            try { target.scrollIntoView({behavior:'smooth', block:'center'}); } catch (e) { target.scrollIntoView(); }
            setTimeout(() => {
                try {
                    const focusEl = target.matches && target.matches('input,select,textarea,button') ? target : target.querySelector('input,select,textarea,button');
                    if (focusEl && typeof focusEl.focus === 'function') focusEl.focus({preventScroll:true});
                } catch (e) {}
            }, 350);
        }

        function bindVisitFormCompletionListeners() {
            const form = document.getElementById('visit-form');
            if (!form) return;
            if (form.dataset.completionBound !== '1') {
                form.dataset.completionBound = '1';
                form.addEventListener('keydown', event => {
                    // Enter in a field must not submit a partially completed visit.
                    if (event.key === 'Enter' && event.target.tagName !== 'TEXTAREA' && event.target.id !== 'btn-submit') event.preventDefault();
                });
                form.addEventListener('input', updateVisitSubmitState);
                form.addEventListener('change', updateVisitSubmitState);
                // Uddokta/DSO fields are sometimes filled by JavaScript after selection.
                // Re-check after clicks/keyboard actions too.
                form.addEventListener('click', () => setTimeout(updateVisitSubmitState, 0));
                form.addEventListener('keyup', () => setTimeout(updateVisitSubmitState, 0));
            }
            updateVisitSubmitState();
        }

        async function captureLivePhoto() {
            const video = document.getElementById('camera-video');
            const canvas = document.getElementById('camera-canvas');
            const preview = document.getElementById('photo-preview');
            if (!video.srcObject && /Android/i.test(navigator.userAgent||'')) {
                document.getElementById('visit-native-photo')?.click();
                return;
            }
            if (!video.srcObject) {
                const started = await initCamera();
                if (started) showAlert('Camera ready. Press Capture Selfie again.', 'success');
                return;
            }
            if (!video.videoWidth || !video.videoHeight) {
                await video.play().catch(()=>{});
                await new Promise(r=>setTimeout(r,250));
            }
            const sourceW = video.videoWidth || 1280;
            const sourceH = video.videoHeight || 720;

            // IMPORTANT: never rotate the selfie according to phone/screen orientation.
            // Android already supplies the camera frame in its native display orientation.
            // Phone rotation must therefore NOT rotate the captured person/object.
            const maxSide = 480;
            const scale = Math.min(1, maxSide/sourceW, maxSide/sourceH);
            canvas.width = Math.max(1, Math.round(sourceW*scale));
            canvas.height = Math.max(1, Math.round(sourceH*scale));
            const ctx = canvas.getContext('2d', {alpha:false});
            ctx.setTransform(1,0,0,1,0,0);
            ctx.clearRect(0,0,canvas.width,canvas.height);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

            let photoQuality = 0.46;
            capturedPhotoData = canvas.toDataURL('image/jpeg', photoQuality);
            while (capturedPhotoData.length > 70000 && photoQuality > 0.30) {
                photoQuality -= 0.06;
                capturedPhotoData = canvas.toDataURL('image/jpeg', photoQuality);
            }
            preview.style.setProperty('transform','none','important');
            preview.style.setProperty('rotate','none','important');
            preview.src = capturedPhotoData;
            preview.style.display = 'block';
            video.style.display = 'none';
            stopCamera();
            document.getElementById('btn-capture').classList.add('hidden');
            document.getElementById('btn-recapture').classList.remove('hidden');
            updateVisitSubmitState();
        }

        function resetLivePhoto() {
            stopCamera();
            currentCameraFacing = 'user';
            capturedPhotoData = null;
            document.getElementById('photo-preview').style.display = 'none';
            document.getElementById('camera-video').style.display = 'block';
            document.getElementById('btn-capture').classList.remove('hidden');
            document.getElementById('btn-capture').innerText = '📷 Take Selfie';
            document.getElementById('btn-recapture').classList.add('hidden');

            // Camera stays OFF after reset; user must press Take Selfie again.
            stopCamera();
        }

        // Google reverse-geocoding API. Use a browser-restricted key with Geocoding API enabled.
        // If a dedicated Maps key is not supplied, a non-placeholder Firebase browser key is tried as a fallback.

        function initOSMMap() {
            const el = document.getElementById('osm-map');
            if (!el || typeof L === 'undefined') return;
            if (!osmMap) {
                osmMap = L.map(el, { zoomControl:true, attributionControl:true }).setView([23.8617, 90.3986], 7);
                L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                    maxZoom: 19,
                    attribution: '&copy; OpenStreetMap contributors'
                }).addTo(osmMap);
            }
            setTimeout(() => osmMap.invalidateSize(), 100);
        }

        function updateOSMMap(lat, lon, accuracy) {
            initOSMMap();
            if (!osmMap || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
            const zoom = accuracy && accuracy <= 30 ? 17 : accuracy && accuracy <= 100 ? 16 : 14;
            osmMap.setView([lat, lon], zoom, {animate:true});
            if (osmMarker) osmMap.removeLayer(osmMarker);
            osmMarker = L.marker([lat, lon]).addTo(osmMap)
                .bindPopup(`📍 Current GPS location${accuracy ? `<br>Accuracy: ±${Math.round(accuracy)}m` : ''}`);
            setTimeout(() => osmMap.invalidateSize(), 150);
        }

        let locationAutoRetryTimer = null;
        function scheduleLocationRetry() {
            if (locationAutoRetryTimer) clearTimeout(locationAutoRetryTimer);
            locationAutoRetryTimer = setTimeout(async () => {
                const page = document.getElementById('view-form');
                if (!page || !page.classList.contains('active')) return;
                try { if (await getLocationPermissionState() === 'granted') await fetchGPS(false); } catch (e) {}
            }, 1000);
        }
        // Do not continuously poll GPS on focus/visibility changes.
        // Location is requested when the Visit form opens or the user presses Refresh.

        function shortLocationName(full){
            const segments=String(full||'').split(',').map(x=>x.trim()).filter(Boolean);
            return segments.slice(0,3).join(', ').slice(0,90)||String(full||'').slice(0,90);
        }
        async function reverseGeocodeFallback(lat, lon) {
            // Resolve the actual GPS fix; never reuse an address from nearby coordinates.
            for(const zoom of [18]){
                const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),2500);
                try{
                    const url=`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=${zoom}&addressdetails=1&accept-language=bn,en`;
                    const res=await fetch(url,{cache:'no-store',headers:{Accept:'application/json'},signal:controller.signal});
                    if(!res.ok)continue;
                    const data=await res.json(),a=data.address||{};
                    const parts=[a.road||a.pedestrian,a.neighbourhood||a.suburb||a.quarter||a.village,a.town||a.city||a.municipality||a.county,a.district];
                    const full=parts.map(v=>String(v||'').trim()).filter(Boolean).filter((v,i,arr)=>arr.indexOf(v)===i).join(', ')||String(data.display_name||'').trim();
                    if(full)return {full,short:shortLocationName(full)};
                }catch(e){console.warn('Location name lookup:',e);}finally{clearTimeout(timer);}
            }
            return null;
        }
        function getAccuratePosition(){
            return new Promise((resolve,reject)=>{
                if(!window.isSecureContext)return reject(new Error('Location পেতে HTTPS দিয়ে app খুলুন।'));
                if(!navigator.geolocation)return reject(new Error('এই browser-এ Location সমর্থিত নয়। Chrome দিয়ে খুলুন।'));
                let best=null,watchId=null,done=false,lastError=null,timer=null,earlyTimer=null;
                const finish=error=>{
                    if(done)return;done=true;clearTimeout(timer);clearTimeout(earlyTimer);
                    if(watchId!==null)navigator.geolocation.clearWatch(watchId);
                    if(best)resolve(best);else reject(error||lastError||Object.assign(new Error('GPS পাওয়া যায়নি। Phone Location ON করে খোলা জায়গায় আবার Get Location চাপুন।'),{code:3}));
                };
                const accept=pos=>{
                    if(done||!pos?.coords)return;
                    const {latitude,longitude}=pos.coords,accuracy=Number(pos.coords.accuracy);
                    if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180||!Number.isFinite(accuracy)||accuracy<0)return;
                    if(!best||accuracy<Number(best.coords.accuracy))best=pos;
                    if(accuracy<=80){finish();return;}
                    if(!earlyTimer)earlyTimer=setTimeout(()=>finish(),1800);
                };
                const fail=err=>{
                    if(done)return;
                    if(err?.code===1){finish(Object.assign(new Error('Location permission বন্ধ আছে। Address bar-এর site settings → Location → Allow করুন এবং Phone/Windows Location ON করুন।'),{code:1}));return;}
                    lastError=Object.assign(new Error(err?.code===2?'GPS signal পাওয়া যাচ্ছে না। Device Location ON করে আবার চেষ্টা করুন।':'GPS নিতে সময় শেষ হয়েছে। খোলা জায়গায় আবার Get Location চাপুন।'),{code:err?.code||3});
                };
                // Allow time for the permission prompt and first GPS fix; return a usable fix promptly.
                timer=setTimeout(()=>finish(),35000);
                try{watchId=navigator.geolocation.watchPosition(accept,fail,{enableHighAccuracy:true,maximumAge:0,timeout:25000});}catch(err){fail(err);}
                if(!done)try{navigator.geolocation.getCurrentPosition(accept,fail,{enableHighAccuracy:false,maximumAge:10000,timeout:20000});}catch(err){fail(err);}
                if(done&&watchId!==null)navigator.geolocation.clearWatch(watchId);
            });
        }
        function locationAccuracyText(pos){return `±${Math.round(pos.coords.accuracy)}m`;}
        function showLocationAccuracy(input,pos){
            if(!input||!pos)return;
            let note=document.getElementById(input.id+'-accuracy');
            if(!note){note=document.createElement('small');note.id=input.id+'-accuracy';note.style.cssText='display:block;margin-top:4px;color:#475569;font-size:.75rem';input.insertAdjacentElement('afterend',note);}
            note.textContent='GPS accuracy '+locationAccuracyText(pos)+(pos.coords.accuracy>80?' • আরও নির্ভুল অবস্থানের জন্য খোলা জায়গায় আবার Location চাপুন':'');
        }

        async function getLocationPermissionState() {
            try {
                if (navigator.permissions && navigator.permissions.query) {
                    const result = await navigator.permissions.query({ name: 'geolocation' });
                    return result.state;
                }
            } catch (e) {}
            return 'prompt';
        }

        function setLocationPermissionButton(state) {
            const btn = document.getElementById('btn-location-permission');
            if (!btn) return;
            btn.disabled = false;
            btn.classList.remove('btn-primary','btn-sec');
            if (state === 'granted') {
                btn.classList.add('btn-sec');
                btn.textContent = '✅ Location Ready';
            } else if (state === 'denied') {
                btn.classList.add('btn-primary');
                btn.textContent = '📍 Allow Location';
            } else {
                btn.classList.add('btn-primary');
                btn.textContent = '📍 Allow Location';
            }
        }

        function openDeviceLocationSettings() { try { if (/Android/i.test(navigator.userAgent || '')) { window.location.href = 'intent:#Intent;action=android.settings.LOCATION_SOURCE_SETTINGS;end'; return; } } catch(e) {} showAlert('Phone Settings → Location/GPS → ON করুন, তারপর আবার Location চেষ্টা করুন.', 'info'); }

        function showLocationError(err, notifyUser=true) {
            const nameInput = document.getElementById('gps-location-name');
            const btn = document.getElementById('btn-location-permission');
            const deviceBtn = document.getElementById('btn-device-location');
            if (!nameInput) return;

            nameInput.value = '';
            if (err && err.code === 1) {
                nameInput.placeholder = 'Location permission blocked — allow it in browser settings';
                nameInput.title = 'Chrome: lock icon → Site settings → Location → Allow → Reload.';
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = '📍 Allow Location';
                }
                if(notifyUser)showAlert('Location permission Block করা আছে। Chrome Site settings → Location → Allow করুন।', 'error');
            } else if (err && err.code === 2) {
                nameInput.placeholder = 'Location unavailable — turn on Device Location';
                nameInput.title = 'Turn on Windows/Android Location Services and try again.';
                setLocationPermissionButton('prompt');
                if (deviceBtn) deviceBtn.style.display = /Android/i.test(navigator.userAgent || '') ? 'inline-flex' : 'none';
                if(notifyUser)showAlert('Phone-এর Location/GPS ON করে আবার চেষ্টা করুন।', 'error');
            } else if (err && err.code === 3) {
                nameInput.placeholder = 'GPS timeout — location will retry automatically';
                nameInput.title = 'The device took too long to determine the location.';
                setLocationPermissionButton('prompt');
                if(notifyUser)showAlert('Location পেতে সময় লাগছে। Phone Location ON আছে কি দেখুন, তারপর আবার চেষ্টা করুন।', 'error');
            } else {
                nameInput.placeholder = 'Location unavailable — try again';
                nameInput.title = 'The browser could not determine your location.';
                setLocationPermissionButton('prompt');
                if(notifyUser)showAlert('Location পাওয়া যায়নি। Device Location ON করে আবার চেষ্টা করুন.', 'error');
            }
            updateVisitSubmitState();
        }

        async function requestLocationPermission() {
            const btn = document.getElementById('btn-location-permission');
            if (btn) {
                btn.disabled = true;
                btn.textContent = '📍 Getting Location...';
            }

            try {
                if (!window.isSecureContext && location.hostname !== 'localhost') {
                    throw new Error('Location requires HTTPS');
                }
                if (!navigator.geolocation) {
                    throw new Error('Geolocation is not supported');
                }

                // IMPORTANT: request permission directly from the user's click.
                // Do not block the request just because Permissions API says "denied";
                // browser/OS permission state can be stale until a new geolocation call.
                return await fetchGPS(true);
            } catch (err) {
                console.warn('Location permission request:', err);
                if (err && err.message === 'Location requires HTTPS') {
                    const nameInput = document.getElementById('gps-location-name');
                    if (nameInput) {
                        nameInput.value = '';
                        nameInput.placeholder = 'HTTPS required for location';
                        nameInput.title = 'Open this app using HTTPS or localhost.';
                    }
                    if (btn) {
                        btn.disabled = false;
                        btn.textContent = '📍 Allow Location';
                    }
                    showAlert('Location-এর জন্য HTTPS connection প্রয়োজন.', 'error');
                } else {
                    showLocationError(err);
                }
                return false;
            }
        }

        async function fetchGPS(fromPermissionButton = false) {
            const gpsInput = document.getElementById('gps-location');
            const nameInput = document.getElementById('gps-location-name');
            if (!gpsInput || !nameInput) return false;

            // Never run multiple GPS/reverse-geocode jobs at the same time.
            if (gpsRequestInFlight) return gpsRequestInFlight;

            const previousCoords=gpsInput.value;
            if(!previousCoords){nameInput.value='';nameInput.dataset.fullName='';}
            nameInput.placeholder = 'Getting GPS location...';
            nameInput.title = '';
            updateVisitSubmitState();

            gpsRequestInFlight = (async () => {
                try {
                    if (!navigator.geolocation) throw new Error('Geolocation is not supported');

                    const pos=await getAccuratePosition();
                    const lat = Number(pos.coords.latitude);
                    const lon = Number(pos.coords.longitude);
                    const accuracy = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : 0;
                    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
                        throw new Error('Invalid GPS coordinates');
                    }

                    const coords = `${lat.toFixed(7)}, ${lon.toFixed(7)}`;
                    gpsInput.value = coords;
                    lastGpsCoords = coords;
                    lastGpsAt = Date.now();
                    nameInput.value = `GPS: ${coords}`;
                    nameInput.dataset.fullName = nameInput.value;
                    nameInput.placeholder = 'Finding location name...';
                    showLocationAccuracy(nameInput,pos);
                    updateVisitSubmitState();

                    reverseGeocodeFallback(lat, lon).then(resolvedName=>{
                        if(resolvedName&&gpsInput.value===coords){nameInput.value=resolvedName.short;nameInput.dataset.fullName=resolvedName.full;nameInput.title=resolvedName.full+' • GPS accuracy: ±'+Math.round(accuracy)+'m';}
                    }).catch(()=>{});
                    nameInput.title = `GPS accuracy: ±${Math.round(accuracy)}m`;
                    nameInput.dataset.accuracy=String(Math.round(accuracy));
                    showLocationAccuracy(nameInput,pos);

                    setLocationPermissionButton('granted');
                    const deviceBtn = document.getElementById('btn-device-location');
                    if (deviceBtn) deviceBtn.style.display = 'none';
                    updateVisitSubmitState();
                    return true;
                } catch (err) {
                    console.warn('GPS error:', err);
                    if(!previousCoords){gpsInput.value='';showLocationError(err,fromPermissionButton);}
                    return false;
                } finally {
                    gpsRequestInFlight = null;
                }
            })();

            return gpsRequestInFlight;
        }

        // ----------------------------------------------------
        // ONE UDDOKTA = ONE VISIT PER DAY
        // A Firebase transaction provides a cross-device lock. Historical data is
        // checked first so older reports created before this rule are also respected.
        // ----------------------------------------------------
        async function hasExistingDailyVisit(date, uddoktaNumber) {
            const normalized = normalizeUddoktaNumber(uddoktaNumber);
            if (!date || !normalized) return false;

            if ((reportsData || []).some(r => String(r.date || '') === date && normalizeUddoktaNumber(r.uddoktaNumber || '') === normalized)) {
                return true;
            }
            if (!db) return false;

            const snap = await db.ref('visit_reports').orderByChild('date').equalTo(date).once('value');
            let found = false;
            snap.forEach(child => {
                const r = child.val() || {};
                if (normalizeUddoktaNumber(r.uddoktaNumber || '') === normalized) found = true;
            });
            return found;
        }

        async function visitRestRequest(path,method,body,headers={},timeout=15000){
            const task=()=>visitRestRequestOnce(path,method,body,headers,timeout);
            return method==='GET'?task():retryDmsSessionWrite(task);
        }
        async function visitRestRequestOnce(path,method,body,headers={},timeout=15000){
            if(method==='GET'&&DmsSecureData.isPrivate(path))return {status:200,data:await securePrivateRead(path)};
            const requestUrl=await authenticatedDatabaseUrl(String(firebaseConfig.databaseURL).replace(/\/$/,'')+'/'+String(path||'').split('/').filter(Boolean).map(encodeURIComponent).join('/')+'.json');
            return new Promise((resolve,reject)=>{
                const xhr=new XMLHttpRequest(),base=String(firebaseConfig.databaseURL||'').replace(/\/$/,'');
                const clean=String(path||'').split('/').filter(Boolean).map(encodeURIComponent).join('/');
                const url=new URL(requestUrl);if(method==='PATCH')url.searchParams.set('print','silent');
                xhr.open(method,url.href,true);
                xhr.timeout=timeout;xhr.setRequestHeader('Content-Type','application/json');
                if(method==='PATCH' && path==='' && xhr.upload) xhr.upload.onprogress=event=>{
                    if(!visitSubmitInFlight)return;
                    const button=document.getElementById('btn-submit');
                    if(button&&event.lengthComputable)button.innerText=event.loaded<event.total?'Submitting... '+Math.round(event.loaded/event.total*100)+'%':'Save যাচাই হচ্ছে...';
                };
                Object.entries(headers).forEach(([k,v])=>xhr.setRequestHeader(k,v));
                xhr.onload=()=>{let data=null;try{data=JSON.parse(xhr.responseText||'null');}catch(_){}
                    if(xhr.status>=200&&xhr.status<300||xhr.status===412)resolve({status:xhr.status,data});
                    else {const e=new Error(xhr.status===401||xhr.status===403?'Firebase permission নেই। Database Rules পরীক্ষা করুন।':'সার্ভার save ব্যর্থ ('+xhr.status+'): '+String(data?.error||''));e.status=xhr.status;reject(e);}};
                xhr.onerror=()=>reject(new Error('ইন্টারনেট সংযোগে সমস্যা। একই Visit আবার Submit করুন।'));
                xhr.ontimeout=()=>reject(new Error('সার্ভারের উত্তর সময়মতো আসেনি। একই Visit আবার Submit করুন; নতুন duplicate তৈরি হবে না।'));
                xhr.send(body==null?null:JSON.stringify(body));
            });
        }
        const visitAttemptsInMemory=new Map();
        function getVisitAttempt(date,number){
            const key='dms-visit-attempt:'+currentUser+':'+date+':'+normalizeUddoktaNumber(number);
            let attempt=visitAttemptsInMemory.get(key)||null;try{attempt=attempt||JSON.parse(sessionStorage.getItem(key)||'null');}catch(_){}
            if(!attempt||!attempt.reportId||!attempt.token)attempt={reportId:Date.now()+'_'+Math.random().toString(36).slice(2,8),token:Date.now()+'_'+Math.random().toString(36).slice(2,10)};
            visitAttemptsInMemory.set(key,attempt);
            try{sessionStorage.setItem(key,JSON.stringify(attempt));}catch(_){}
            return Object.assign({key},attempt);
        }
        async function reserveDailyVisit(date,uddoktaNumber,token,reportId){
            const normalized=normalizeUddoktaNumber(uddoktaNumber),safeKey=normalized.replace(/[^0-9A-Za-z_-]/g,'_');
            const path='visit_daily_unique/'+date+'/'+safeKey;
            try{
                const result=await visitRestRequest(path,'PUT',{token,reportId,user:currentUser,uddoktaNumber:normalized,reservedAt:firebase.database.ServerValue.TIMESTAMP},{'if-match':'null_etag'},12000);
                return {committed:result.status!==412||result.data?.token===token,ref:null,supported:true};
            }catch(e){
                if(e.status===401||e.status===403)throw Error('Visit reservation অনুমোদিত হয়নি। আবার Login করে চেষ্টা করুন।');
                throw e;
            }
        }

        function showSubmitSuccessPopup() {
            const popup = document.getElementById('submit-success-popup');
            if (!popup) return;
            popup.classList.add('show');
            document.body.style.overflow = 'hidden';
            setTimeout(() => {
                const ok = popup.querySelector('.success-ok-btn');
                if (ok) ok.focus();
            }, 50);
            clearTimeout(window.__submitSuccessPopupTimer);
            window.__submitSuccessPopupTimer = setTimeout(closeSubmitSuccessPopup, 3000);
        }

        function closeSubmitSuccessPopup() {
            const popup = document.getElementById('submit-success-popup');
            if (popup) popup.classList.remove('show');
            document.body.style.overflow = '';
        }

        // ----------------------------------------------------
        // 2. SUBMIT REPORT TO FIREBASE REALTIME DATABASE
        // ----------------------------------------------------
        document.getElementById('visit-form').addEventListener('submit', async function(e) {
            e.preventDefault();
            if (visitSubmitInFlight) return;
            if (!currentUser) { showAlert('লগইন যাচাই হয়নি। আবার লগইন করুন।', 'error'); return; }
            if (navigator.onLine === false) { showAlert('ইন্টারনেট সংযোগ নেই। সংযোগ চালু করে আবার Submit করুন।', 'error'); return; }
            if (!isVisitFormComplete()) {
                visitSubmitValidationAttempted = true;
                focusFirstInvalidVisitField(updateVisitSubmitState());
                showAlert('সব প্রয়োজনীয় তথ্য, Selfie ও GPS পূরণ করে Submit করুন।', 'error');
                return;
            }
            visitSubmitInFlight = true;
            updateVisitSubmitState();
            try {

            // Location is mandatory. If it is missing, ask the browser for permission
            // directly from this Submit click and try to obtain the current GPS position.
            const gpsEl = document.getElementById('gps-location');
            const locationNameEl = document.getElementById('gps-location-name');
            const locationMissing = !gpsEl || !String(gpsEl.value || '').trim() ||
                !locationNameEl || !String(locationNameEl.value || '').trim() ||
                String(locationNameEl.value || '').trim() === 'Getting location...';
            if (locationMissing) {
                const gotLocation = await requestLocationPermission();
                const gpsReady = gotLocation && gpsEl && String(gpsEl.value || '').trim() &&
                    locationNameEl && String(locationNameEl.value || '').trim();
                if (!gpsReady) {
                    visitSubmitValidationAttempted = true;
                    updateVisitSubmitState();
                    try { locationNameEl.scrollIntoView({behavior:'smooth', block:'center'}); } catch(e) {}
                    return;
                }
            }

            if (!isVisitFormComplete()) {
                visitSubmitValidationAttempted = true;
                const invalidState = updateVisitSubmitState();
                const labels = {'visit-date':'Visit Date','dso-number':'DSO Number','uddokta-number':'Uddokta নির্বাচন','uddokta-name':'Uddokta Name','feedback':'Visit Feedback','festoon-status':'Festoon','banner-status':'Banner','file-status':'File','gps-location-name':'GPS Location'};
                const missing = invalidState.invalidFields.map(id=>labels[id]||id);
                if (invalidState.selfieMissing) missing.push('Selfie');
                showAlert('পূরণ করুন: ' + missing.join(', '), 'error');
                focusFirstInvalidVisitField(invalidState);
                return;
            }
            visitSubmitValidationAttempted = false;
            updateVisitSubmitState();

            const locationName = document.getElementById('gps-location-name').value.trim();

            if (!capturedPhotoData) {
                showAlert('Visit Uddokta selfie is required!', 'error');
                return;
            }

            const feedbackValue = document.getElementById('feedback').value.trim();
            const festoonValue = document.getElementById('festoon-status').value;
            const bannerValue = document.getElementById('banner-status').value;
            const fileValue = document.getElementById('file-status').value;
            if (!feedbackValue) {
                showAlert('Visit Feedback পূরণ না করলে Submit করা যাবে না.', 'error');
                return;
            }
            if (!festoonValue || !bannerValue || !fileValue) {
                showAlert('Festoon, Banner এবং File status পূরণ না করলে Submit করা যাবে না.', 'error');
                return;
            }

            const btnSubmit = document.getElementById('btn-submit');
            if (!db) {
                showAlert('Firebase connection is not ready. Please refresh the page and try again.', 'error');
                updateVisitSubmitState();
                return;
            }

            const visitDateValue = document.getElementById('visit-date').value || getDhakaToday();
            const visitUddoktaNumber = document.getElementById('uddokta-number').value;
            btnSubmit.disabled = true;
            btnSubmit.innerText = 'Submitting...';

            let dailyReservation = null;
            const visitAttempt = getVisitAttempt(visitDateValue,visitUddoktaNumber);
            const reservationToken = visitAttempt.token;
            try {
                // Fast duplicate check: use already-loaded local reports first, then one atomic Firebase transaction.
                // This removes the previous extra full-day Firebase query that made Submit slow.
                const normalizedVisitNo = normalizeUddoktaNumber(visitUddoktaNumber);
                const existsLocally = (reportsData || []).some(r =>
                    String(r.date || '') === visitDateValue &&
                    normalizeUddoktaNumber(r.uddoktaNumber || '') === normalizedVisitNo
                );
                if (existsLocally) {
                    showAlert('এই Uddokta-কে আজ ইতোমধ্যে Visit করা হয়েছে। একই দিনে একই Uddokta একবারের বেশি Visit করা যাবে না।', 'error');
                    return;
                }
                dailyReservation = await reserveDailyVisit(visitDateValue, visitUddoktaNumber, reservationToken, visitAttempt.reportId);
                if (!dailyReservation.committed) {
                    showAlert('এই Uddokta-কে আজ ইতোমধ্যে Visit করা হয়েছে। একই দিনে একই Uddokta একবারের বেশি Visit করা যাবে না।', 'error');
                    return;
                }
            } catch (duplicateCheckError) {
                throw duplicateCheckError;
            } finally {
                if (!dailyReservation || !dailyReservation.committed) {
                    btnSubmit.disabled = false;
                    btnSubmit.innerText = 'Submit';
                    updateVisitSubmitState();
                }
            }

            const reportId = visitAttempt.reportId;
            const newReport = {
                id: reportId,
                user: currentUser,
                date: visitDateValue,
                visitTime: new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', hour12: true }),
                visitTimestamp: Date.now(),
                dsoWallet: document.getElementById('dso-number').value,
                dsoNumber: document.getElementById('dso-number').value,
                uddoktaName: document.getElementById('uddokta-name').value,
                uddoktaNumber: document.getElementById('uddokta-number').value,
                dssName: document.getElementById('dss-name').value,
                feedback: feedbackValue,
                festoonStatus: document.getElementById('festoon-status').value,
                bannerStatus: document.getElementById('banner-status').value,
                fileStatus: document.getElementById('file-status').value,
                reviewStatus: 'Pending',
                reviewUpdatedAt: '',
                reviewUpdatedBy: '',
                photo: capturedPhotoData,
                locationName: document.getElementById('gps-location-name').dataset.fullName || document.getElementById('gps-location-name').value,
                gps: document.getElementById('gps-location').value,
                timestamp: (firebase.apps && firebase.apps.length && db) ? firebase.database.ServerValue.TIMESTAMP : Date.now()
            };

            try {
                // Keep heavy photo outside report metadata so every user does not download
                // all historical images on each login.
                const reportForDb = Object.assign({}, newReport);
                const photoForDb = reportForDb.photo || '';
                delete reportForDb.photo;
                reportForDb.hasPhoto = !!photoForDb;
                const multi = {};
                multi['visit_reports/' + reportId] = reportForDb;
                multi['visit_reports_index/' + reportId] = reportForDb;
                if (photoForDb) multi['visit_report_photos/' + reportId] = photoForDb;
                if ([newReport.festoonStatus,newReport.bannerStatus,newReport.fileStatus].includes('Not OK')) multi['visit_notices/' + reportId] = buildReviewNotice(reportId,newReport);
                multi['dms_live_update_signal'] = {type:'visit',revision:Date.now(),reportId};
                await visitRestRequest('', 'PATCH', multi, {}, 25000);
                visitAttemptsInMemory.delete(visitAttempt.key);
                try{sessionStorage.removeItem(visitAttempt.key);}catch(_){}
                if(!reportsData.some(r=>String(r.id||r.reportId)===reportId)) reportsData.push(newReport);
                newReport.hasPhoto = !!photoForDb;
                const anyNotOk = [newReport.festoonStatus,newReport.bannerStatus,newReport.fileStatus].includes('Not OK');
                // Show success immediately after the report itself is saved. Secondary notice write runs in background.
                showSubmitSuccessPopup();
                // A successful submit always starts a completely fresh Visit form.
                clearVisitFormForNewVisit();
                // Automatically prepare a fresh GPS location for the next visit after every successful submit.
                setTimeout(() => {
                    try { if (lastGpsCoords) fetchGPS(false); } catch (gpsError) { console.warn('Auto location refresh after submit failed:', gpsError); }
                }, 250);
            } catch (err) {
                // Preserve the reservation and report ID: a lost response may already be saved.
                // Retrying writes the same report atomically instead of creating a second visit.
                showAlert('Error saving data to Firebase: ' + err.message, 'error');
            } finally {
                btnSubmit.disabled = false;
                btnSubmit.innerText = 'Submit';
                updateVisitSubmitState();
            }
            } catch (unexpectedError) {
                console.error('Visit submit failed:', unexpectedError);
                showAlert('Visit জমা দেওয়া যায়নি: ' + (unexpectedError.message || 'আবার চেষ্টা করুন।'), 'error');
            } finally {
                visitSubmitInFlight = false;
                const submitButton = document.getElementById('btn-submit');
                if (submitButton) submitButton.innerText = 'Submit';
                updateVisitSubmitState();
            }
        });

        // ----------------------------------------------------
        // 3. LISTEN TO REALTIME FIREBASE UPDATES
        // ----------------------------------------------------
        function scheduleRenderReports() {
            if (renderReportsTimer) cancelAnimationFrame(renderReportsTimer);
            renderReportsTimer = requestAnimationFrame(() => {
                renderReportsTimer = null;
                if (document.getElementById('view-daily')?.classList.contains('active')) {
                    renderReports();
                }
            });
        }

        function scheduleDashboardChartRender() {
            if (dashboardRenderTimer) cancelAnimationFrame(dashboardRenderTimer);
            dashboardRenderTimer = requestAnimationFrame(() => {
                dashboardRenderTimer = null;
                if (document.getElementById('view-dashboard')?.classList.contains('active')) {
                    renderDashboardVisitChart();
                }
            });
        }

        function loadFastReportsCache() {
            try {
                const cached = JSON.parse(privateDataStorage.getItem(REPORTS_CACHE_KEY) || '[]');
                if (Array.isArray(cached) && cached.length) {
                    reportsData = cached;
                    updateDashboard(false);
                    if (document.getElementById('view-daily')?.classList.contains('active')) scheduleRenderReports();
                }
            } catch(e) {}
        }

        function applyLightReportSnapshot(data) {
            if(!currentUser)return;
            const rows = Object.keys(data || {}).map(key => {
                const r = Object.assign({}, data[key] || {});
                r.reportId = r.reportId || key;
                r.id = r.id || r.reportId;
                // List/dashboard never needs Base64 image bytes.
                if (r.photo) { r.hasPhoto = true; delete r.photo; }
                return r;
            });
            rows.sort((a,b) => Number(b.visitTimestamp || b.timestamp || 0) - Number(a.visitTimestamp || a.timestamp || 0));
            reportsData = rows;
            try { privateDataStorage.setItem(REPORTS_CACHE_KEY, JSON.stringify(rows.slice(0, 2500))); } catch(e) {}
            if (document.getElementById('view-daily')?.classList.contains('active')) scheduleRenderReports();
            updateDashboard(false);
        }

        function listenFirebaseData() {
            if (!db) return;
            const activeBody = document.getElementById('reports-table-body');
            if (activeBody && !reportsData.length) activeBody.innerHTML = '<tr class="report-loading-row"><td colspan="11">Loading visit data...</td></tr>';

            // FAST PATH: lightweight report index contains no Base64 photos.
            // This keeps dashboard/report loading fast and exact once the index exists.
            const indexRef = db.ref('visit_reports_index'),user=currentUser,generation=appSessionGeneration;
            let revision=0;
            indexRef.on('value', (snapshot) => {
                const token=++revision,valid=()=>currentUser===user&&appSessionGeneration===generation&&token===revision;
                if(!valid())return;
                const data = snapshot.val() || {};
                if (Object.keys(data).length) {
                    applyLightReportSnapshot(data);
                    if(document.getElementById('view-daily')?.classList.contains('active'))ensureReportModeData(visitReportMode).catch(()=>{});
                    return;
                }
                // Compatibility fallback for older databases. Limit the first payload so
                // embedded photos cannot freeze the whole app. Admin/DM will build the
                // lightweight index in the background from this batch.
                db.ref('visit_reports').orderByChild('timestamp').limitToLast(500).once('value').then(legacySnap => {
                    if(!valid())return;
                    const legacy = legacySnap.val() || {};
                    applyLightReportSnapshot(legacy);
                    const info = getRoleInfo();
                    if ((info.role === 'Admin' || info.role === 'DM') && Object.keys(legacy).length) {
                        const updates = {};
                        Object.keys(legacy).forEach(key => {
                            const x = Object.assign({}, legacy[key] || {});
                            x.reportId = x.reportId || key;
                            x.id = x.id || x.reportId;
                            if (x.photo) { x.hasPhoto = true; delete x.photo; }
                            updates[key] = x;
                        });
                        db.ref('visit_reports_index').update(updates).catch(()=>{});
                    }
                }).catch(err => console.warn('Visit report fallback sync error:', err));
            }, err => console.warn('Visit report index sync error:', err));
        }

        // initializeFirebaseServices() attaches the connection monitor after the
        // deferred SDK becomes available.

        let visitReportMode = 'my';

        function closeVisitMenu(){
            const panel=document.getElementById('visit-menu-panel');
            if(panel) panel.classList.remove('open');
        }

        function toggleVisitMenu(e){
            if(e){ e.preventDefault(); e.stopPropagation(); }
            const panel=document.getElementById('visit-menu-panel');
            if(!panel) return;
            if(typeof closeReportsMenu==='function')closeReportsMenu();
            if(typeof closeKycMenu==='function')closeKycMenu();
            panel.classList.toggle('open');
        }

        function visitMenuAction(mode){
            closeVisitMenu();
            if(mode==='new'){ switchTab('form'); return; }
            visitReportMode=mode;
            // Final compatibility loader: the lightweight index can be incomplete when
            // older reports were created before visit_reports_index existed. Load only
            // the report scope the user opens, merge it with the fast index, and never
            // replace already loaded rows. This keeps DSO/DSS/My reports accurate.
            ensureReportModeData(mode).catch(err => console.warn('Scoped report sync error:', err));
            const reportDate = document.getElementById('filter-date');
            if (reportDate) reportDate.value = ''; // show the whole selected month by default; user can choose an exact date
            const reportMonth = document.getElementById('filter-month');
            if (reportMonth && !reportMonth.value) reportMonth.value = getDhakaToday().slice(0,7);
            switchTab('daily');
        }

        function updateVisitMenuForRole(){
            const role=getRoleInfo().role;
            document.querySelectorAll('.role-dss-option').forEach(el=>el.classList.toggle('hidden',role!=='DSS'));
            document.querySelectorAll('.role-dm-option').forEach(el=>el.classList.toggle('hidden',role!=='DM'));
            document.querySelectorAll('.role-admin-option').forEach(el=>el.classList.toggle('hidden',role!=='Admin'));
            const newBtn=document.querySelector('.visit-menu-btn[onclick="visitMenuAction(\'new\')"]');
            if(newBtn) newBtn.classList.toggle('hidden',role==='Admin');
            const myBtn=document.getElementById('visit-menu-my');
            if(myBtn) myBtn.classList.toggle('hidden',role==='Admin');
        }

        let legacyVisitSnapshot=null;
        function mergeReportObjectsIntoData(data){
            const map = new Map();
            (reportsData || []).forEach(r => {
                const k = String(r.reportId || r.id || (String(r.user||'')+'|'+String(r.visitTimestamp||r.timestamp||'')+'|'+String(r.uddoktaNumber||'')));
                map.set(k, r);
            });
            Object.keys(data || {}).forEach(key => {
                const r = Object.assign({}, data[key] || {});
                r.reportId = r.reportId || key;
                r.id = r.id || r.reportId;
                if (r.photo) { r.hasPhoto = true; delete r.photo; }
                const k = String(r.reportId || r.id || key);
                map.set(k, Object.assign({}, r, map.get(k) || {}));
            });
            reportsData = Array.from(map.values()).sort((a,b)=>Number(b.visitTimestamp||b.timestamp||0)-Number(a.visitTimestamp||a.timestamp||0));
            try { privateDataStorage.setItem(REPORTS_CACHE_KEY, JSON.stringify(reportsData.slice(0,3000))); } catch(e) {}
            updateDashboard(false);
            if(document.getElementById('view-daily')?.classList.contains('active')) scheduleRenderReports();
        }

        // Scoped Firebase queries are filtered locally by secure-data.js, so every
        // legacy query used to fetch the same authorized server snapshot again.
        // One read per session/version window preserves the exact filters.
        function readLegacyVisitSnapshot(){
            const user=currentUser,generation=appSessionGeneration,now=Date.now();
            if(legacyVisitSnapshot?.user===user&&legacyVisitSnapshot.generation===generation&&
               (legacyVisitSnapshot.pending||now-legacyVisitSnapshot.completedAt<300000))return legacyVisitSnapshot.promise;
            const job={user,generation,pending:true,completedAt:0,promise:null};
            job.promise=securePrivateRead('visit_reports').then(data=>{
                if(currentUser!==user||appSessionGeneration!==generation)throw Error('Login session changed');
                // Keep only lightweight fields in memory; photo bytes are loaded separately on demand.
                const rows={};
                for(const [key,value] of Object.entries(data||{})){
                    const row={...value};if(row.photo){row.hasPhoto=true;delete row.photo;}rows[key]=row;
                }
                job.pending=false;job.completedAt=Date.now();return rows;
            }).catch(error=>{if(legacyVisitSnapshot===job)legacyVisitSnapshot=null;throw error;});
            legacyVisitSnapshot=job;return job.promise;
        }

        async function ensureReportModeData(mode){
            if(!db || !currentUser) return;
            const role=getRoleInfo();
            let jobs=[];
            if(mode==='my') {
                jobs=[['user', String(currentUser)]];
            } else if(mode==='dss') {
                if(role.role==='DSS') jobs=[['user', String(currentUser)]];
                else if(role.role==='DM' || role.role==='Admin') jobs=Object.keys(DSS_LOGIN_IDS).map(id=>['user',id]);
            } else if(mode==='dso' || mode==='dso-wise') {
                let wallets=[];
                if(role.role==='DSO') wallets=[normalizeScopeWallet(role.dsoWallet||currentUser)];
                else if(role.role==='DSS') wallets=Array.from(getAssignedDsoWalletsForDss(role.dssName));
                else if(role.role==='DM' || role.role==='Admin') {
                    const set=new Set();
                    (uddoktaDB||[]).forEach(x=>{ const w=normalizeScopeWallet(x&&x[0]); if(w) set.add(w); });
                    // Always include all valid DSO keys even if master is still syncing.
                    for(const wallet of configuredDsoWallets()) set.add(wallet);
                    wallets=Array.from(set);
                }
                // Legacy Firebase rows are inconsistent: DSO may be stored as 801,
                // 1332517801 or 01332517801 and under dsoWallet/dsoNumber/user.
                const seenJobs=new Set();
                wallets.forEach(w=>{
                    const short=normalizeScopeWallet(w);
                    if(!/^8(?:0[1-9]|[1-9]\d)$/.test(short)) return;
                    const suffix=String(Number(short)-800).padStart(2,'0');
                    const variants=[short,'13325178'+suffix,'013325178'+suffix];
                    variants.forEach(v=>['dsoWallet','dsoNumber','user'].forEach(child=>{
                        const sig=child+'|'+v;
                        if(!seenJobs.has(sig)){ seenJobs.add(sig); jobs.push([child,v]); }
                    }));
                });
            } else return;
            // Preserve the original strict equalTo comparisons for each legacy field,
            // but evaluate their union once against the already authorized snapshot.
            if((mode==='dso'||mode==='dso-wise') && role.role==='DSO'){
                const w=normalizeScopeWallet(role.dsoWallet||currentUser);
                const short=w && w.startsWith('13325178') ? String(800+Number(w.slice(-2))) : '';
                if(short)jobs.push(['user',short]);
            }
            if(!jobs.length)return;
            const user=currentUser,generation=appSessionGeneration;
            const allowed=new Map();
            for(const [field,value] of jobs){if(!allowed.has(field))allowed.set(field,new Set());allowed.get(field).add(value);}
            const data=await readLegacyVisitSnapshot();
            if(currentUser!==user||appSessionGeneration!==generation)return;
            const merged={};
            for(const [key,row] of Object.entries(data)){
                if([...allowed].some(([field,values])=>values.has(row?.[field]??null)))merged[key]=row;
            }
            if(Object.keys(merged).length)mergeReportObjectsIntoData(merged);
        }

        function getMyVisitRows(){
            const me=String(currentUser||'').trim().toLowerCase();
            return reportsData.filter(r=>String(r.user||'').trim().toLowerCase()===me);
        }

        function isDsoSubmittedReport(r) {
            // Canonical DSO check: accepts legacy/current DSO login formats while
            // excluding Admin/DM/DSS accounts. Some old rows have only user ID,
            // some have dsoWallet/dsoNumber in a different format.
            const rawUser = String(r?.user || r?.submittedBy || r?.createdBy || '').trim();
            const lower = rawUser.toLowerCase();
            if (!rawUser || lower==='admin' || lower==='zahangir' || lower==='dm-zahangir' || isDssLoginUser(lower)) return false;
            const userWallet = normalizeScopeWallet(rawUser);
            if (!/^8(?:0[1-9]|[1-9]\d)$/.test(userWallet)) return false;
            const reportWallet = normalizeScopeWallet(r?.dsoWallet || r?.dsoNumber || rawUser);
            return !reportWallet || reportWallet === userWallet;
        }

        function getVisitRowsForMode(){
            const role=getRoleInfo();
            // Amar Visit Report: STRICTLY the currently logged-in ID only.
            if(visitReportMode==='my') return getMyVisitRows();

            // DSS Visit Report: STRICTLY reports submitted from a DSS login ID.
            // DSO/DM/Admin submissions are never allowed here, even if the Uddokta/DSO belongs to that DSS.
            if(visitReportMode==='dss') return (reportsData || []).filter(r=>{
                const submitter = String(r.user || '').trim().toLowerCase();
                if(!isDssLoginUser(submitter)) return false;
                if(role.role==='DSS') return submitter === String(currentUser || '').trim().toLowerCase();
                return role.role==='DM' || role.role==='Admin';
            });

            // DSO Visit Report: STRICTLY reports submitted from a DSO login ID.
            // DSS/DM/Admin submissions are never allowed here.
            if(visitReportMode==='dso' || visitReportMode==='dso-wise') return (reportsData || []).filter(r=>{
                const w = normalizeScopeWallet(r.dsoWallet || r.dsoNumber);
                const rawUser = String(r.user || r.submittedBy || r.createdBy || '').trim();
                const submitter = normalizeScopeWallet(rawUser);
                if(!isDsoSubmittedReport(r)) return false;
                if(role.role==='DSO') return submitter === normalizeScopeWallet(currentUser);
                if(role.role==='DSS') return getAssignedDsoWalletsForDss(role.dssName).has(w);
                return role.role==='DM' || role.role==='Admin';
            });
            return reportsData.filter(canSeeReport);
        }

        function getVisitModeLabel(){
            const role=getRoleInfo().role;
            if(visitReportMode==='my') return ['Amar Visit Report',''];
            if(visitReportMode==='dss') return ['DSS Visit Report',''];
            if(visitReportMode==='dso-wise') return ['DSO Visit Report — DSS Wise',''];
            if(visitReportMode==='dso') return ['DSO Visit Report',''];
            return ['Visit Report','সব অনুমোদিত Visit Report'];
        }

        function toggleMobileNav(force) {
            const nav = document.getElementById('app-nav');
            const overlay = document.getElementById('mobile-nav-overlay');
            const btn = document.getElementById('mobile-menu-btn');
            if (!nav) return;
            const shouldOpen = typeof force === 'boolean' ? force : !nav.classList.contains('mobile-open');
            nav.classList.toggle('mobile-open', shouldOpen);
            if (overlay) overlay.classList.toggle('open', shouldOpen);
            if (btn) { btn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false'); btn.textContent = shouldOpen ? '✕' : '☰'; }
            document.body.classList.toggle('mobile-nav-open', shouldOpen);
        }
        function closeMobileNav() { toggleMobileNav(false); }
        window.addEventListener('resize', () => { if (window.innerWidth > 767) closeMobileNav(); });

function deferVisiblePageWork(tab,task){
 const run=()=>{if(document.getElementById('view-'+tab)?.classList.contains('active'))task();};
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>requestAnimationFrame(run));else setTimeout(run,0);
}
        function switchTab(tab) {
            const dssReport = getRoleInfo().role==='DSS' ? {'morning-report':'morning','afternoon-report':'afternoon','mtd-degrowth':'degrowth'}[tab] : '';
            if(dssReport)tab='dss-report-summary';
            if (tab === 'mtd-degrowth' && !['Admin','DM','DSS','DSO'].includes(getRoleInfo().role)) return;
            if(getRoleInfo().role==='DSS'&&tab==='uddokta'){showAlert('এই রিপোর্ট দেখার অনুমতি নেই। KYC দেখতে পারবেন।','error');tab='kyc-status';}
            if (tab === 'settings') tab = 'change-pass';
            closeVisitMenu();
            if(typeof closeReportsMenu==='function')closeReportsMenu();
            if (typeof closeKycMenu === 'function') closeKycMenu();
            closeMobileNav();
            // Never allow app navigation before successful login.
            if (!currentUser) {
                const lv = document.getElementById('view-login');
                const ma = document.getElementById('main-app');
                const ub = document.getElementById('user-info-bar');
                const an = document.getElementById('app-nav');
                if (lv) { lv.classList.add('login-visible','active'); lv.classList.remove('hidden'); }
                if (ma) { ma.classList.add('hidden'); ma.classList.remove('app-visible'); }
                if (ub) { ub.classList.add('hidden'); ub.classList.remove('user-visible'); }
                if (an) { an.classList.add('hidden'); an.classList.remove('nav-visible'); }
                return;
            }
            if (mustChangeDefaultPassword && tab !== 'change-pass') {
                applyPasswordChangeRequirement();
                tab = 'change-pass';
                setTimeout(() => document.getElementById('old-password')?.focus(), 0);
            }
            if ((tab === 'admin' || tab === 'device-approval' || tab === 'login-info' || tab === 'uploads') && currentUser !== 'admin') return;
            if (tab === 'monthly-performance' && !['Admin','DM','DSS','DSO'].includes(getRoleInfo().role)) return;
            if (tab === 'morning-upload' && getRoleInfo().role !== 'Admin') return;
            if (tab === 'afternoon-upload' && getRoleInfo().role !== 'Admin') return;
            if (tab === 'assignment-upload' && getRoleInfo().role !== 'Admin') return;
            if (tab === 'login-info') { try { startAdminLoginMonitoring(); loadAdminLoginInfo(); loadAdminLatestLoginAlert(); } catch (_) {} }
            // Single-page navigation: ONLY the clicked page is visible.
            const pages = ['dashboard','visit-feedback','form','daily','notices','admin','device-approval','uploads','login-info','change-pass','morning-upload','morning-report','afternoon-upload','afternoon-report','assignment-upload','monthly-performance','mtd-degrowth','dss-report-summary','kyc-collection','kyc-status'];
            pages.forEach(name => {
                const el = document.getElementById('view-' + name);
                if (!el) return;
                el.classList.remove('active');
                el.classList.add('hidden');
                el.setAttribute('aria-hidden', 'true');
            });

            ['dashboard','form','daily','notices','admin','device-approval','uploads','login-info','settings','reports','kyc'].forEach(name => {
                const nav = document.getElementById('nav-' + name);
                if (nav) nav.classList.remove('active');
            });

            const page = document.getElementById('view-' + tab);
            if (page) {
                page.classList.remove('hidden');
                page.classList.add('active');
                page.setAttribute('aria-hidden', 'false');syncReportUploadClock();
                db?.refreshVisibleScopedReads?.();
            }

            const navId = ['morning-upload','afternoon-upload','assignment-upload'].includes(tab) ? 'nav-uploads' : tab === 'change-pass' ? 'nav-settings' : ((tab === 'daily' || tab === 'form' || tab === 'visit-feedback') ? 'nav-visit' : ((tab === 'morning-upload' || tab === 'morning-report' || tab === 'afternoon-upload' || tab === 'afternoon-report' || tab === 'assignment-upload' || tab === 'monthly-performance' || tab === 'mtd-degrowth' || tab === 'dss-report-summary') ? 'nav-reports' : ((tab === 'kyc-collection' || tab === 'kyc-status') ? 'nav-kyc' : 'nav-' + tab)));
            const nav = document.getElementById(navId);
            if (nav) nav.classList.add('active');

            // Start report loading as soon as its page becomes visible. Keep this
            // before camera/dashboard work so an unrelated UI error cannot leave
            // the report stuck on the static "No report generated" placeholder.
            if (tab === 'monthly-performance') deferVisiblePageWork(tab,()=>window.openPerformanceReport());
            if (tab === 'dss-report-summary' && dssReport) deferVisiblePageWork(tab,()=>window.openDssReportSummary(dssReport));
            if (tab === 'mtd-degrowth') deferVisiblePageWork(tab,()=>window.openMtdDegrowthReport());
            if (tab === 'morning-report') deferVisiblePageWork(tab,() => { try { loadMorningReport(); } catch (e) { console.error('Morning report load error:', e); } });
            if (tab === 'afternoon-report') deferVisiblePageWork(tab,() => { try { loadAfternoonReport(); } catch (e) { console.error('Afternoon report load error:', e); } });
            if (tab === 'kyc-collection') setTimeout(() => { try { populateKycDsoWallets(); if(document.getElementById('kyc-location')?.value)return; getLocationPermissionState().then(permission=>{if(permission==='granted')fetchKycLocation(false);}); } catch (e) {} }, 0);
            if (tab === 'kyc-status') deferVisiblePageWork(tab,()=>{startKycRealtime();refreshKycSnapshot();renderKycStatus();});

            // Camera must remain OFF unless the user explicitly starts selfie capture.
            if (tab !== 'form') stopCamera();
            if (tab !== 'kyc-collection' && typeof stopKycShopCamera === 'function') stopKycShopCamera();

            if (tab === 'form') {
                // Camera stays OFF. Start one GPS request only when the form needs it.
                stopCamera();
                const gpsName = document.getElementById('gps-location-name');
                const gpsValue = document.getElementById('gps-location');
                if (gpsName && gpsValue && (!gpsName.value || !gpsValue.value)) {
                    setTimeout(() => { try { fetchGPS(false); } catch (e) {} }, 0);
                }
            }
            if (tab === 'daily') {
                db?.refreshScopedReads?.('visit');
                ensureReportModeData(visitReportMode).catch(()=>{});
                populateDsoFilter();
                scheduleRenderReports();
            }
            if (tab === 'device-approval') deferVisiblePageWork(tab,()=>window.DmsDeviceAdmin?.open());
            if (tab === 'notices') renderNotices();
            if (tab === 'visit-feedback') window.DmsVisitFeedback?.open();
            if (tab === 'dashboard') {
                const generation=appSessionGeneration;
                deferVisiblePageWork(tab,()=>{if(currentUser&&appSessionGeneration===generation&&!mustChangeDefaultPassword)window.DmsTargets?.open();});
            }
            if (tab === 'uploads') { const month=document.getElementById('target-upload-month'); if(!month.value)month.value=getDhakaToday().slice(0,7); }
            if (tab === 'morning-upload') { const input=document.getElementById('morning-target-date'); const today=getDhakaToday(); input.max=today; if(!input.value)input.value=today; }
        }

        function populateDsoFilter(){
            const sel = document.getElementById('filter-dso');
            if (!sel) return;

            const current = normalizeScopeWallet(sel.value || '');
            const info = getRoleInfo();
            const mode = visitReportMode;
            const selectedDss = String((document.getElementById('filter-dss') || {}).value || '').trim();

            sel.innerHTML = '<option value="">All DSO</option>';

            let wallets = [];

            if (info.role === 'DSO') {
                wallets = [normalizeScopeWallet(info.dsoWallet)];
            } else if (info.role === 'DSS') {
                // DSS user can only see its own assigned DSO list.
                wallets = Array.from(getAssignedDsoWalletsForDss(info.dssName));
            } else if (mode === 'dso' || mode === 'dso-wise') {
                // DM/Admin: when a DSS is selected, show ONLY that DSS's assigned DSOs.
                if (selectedDss) {
                    wallets = Array.from(getAssignedDsoWalletsForDss(selectedDss));
                } else {
                    for (const wallet of configuredDsoWallets()) wallets.push('1332517'+wallet);
                }
            } else {
                for (const wallet of configuredDsoWallets()) wallets.push('1332517'+wallet);
            }

            wallets = [...new Set(wallets.map(normalizeScopeWallet).filter(Boolean))]
                .sort((a,b) => Number(a) - Number(b));

            wallets.forEach(wallet => {
                const suffix = wallet.slice(-2);
                const dsoNum = String(800 + Number(suffix));
                sel.insertAdjacentHTML(
                    'beforeend',
                    `<option value="${wallet}">${dsoNum}</option>`
                );
            });

            if (wallets.includes(current)) sel.value = current;
            else sel.value = '';
        }

        function resetDailyFilters(){
            const d=document.getElementById('filter-date'), m=document.getElementById('filter-month'), s=document.getElementById('filter-dso'), ds=document.getElementById('filter-dss'), q=document.getElementById('filter-search'), rt=document.getElementById('filter-report-type');
            if(d) d.value=''; if(m) m.value=getDhakaToday().slice(0,7); if(s) s.value=''; if(q) q.value=''; if(rt) rt.value='all';
            const role=getRoleInfo();
            if(ds) ds.value = role.role === 'DSS' ? String(role.dssName || '') : '';
            renderReports();
        }

        function updateDmAdminReportCards() {
            const info = getRoleInfo();
            const today = getDhakaToday();
            const month = ((document.getElementById('filter-month') || {}).value || today.slice(0,7));
            const mode = visitReportMode;
            const c0 = document.getElementById('report-total-uddokta');
            const c1 = document.getElementById('report-total-visit-count');
            const c2 = document.getElementById('report-unique-visit');
            const l0 = document.getElementById('report-card-0-label');
            const l1 = document.getElementById('report-card-1-label');
            const l2 = document.getElementById('report-card-2-label');
            if(l0) l0.innerText = 'Total Uddokta';

            // AMAR VISIT: only the exact currently logged-in ID.
            if(mode === 'my') {
                const me = String(currentUser || '').trim().toLowerCase();
                const ownRows = (reportsData || []).filter(r => String(r.user || '').trim().toLowerCase() === me);
                if(l1) l1.innerText = 'Total Visit (Month)';
                if(l2) l2.innerText = 'Today Visit';
                if(c0) c0.innerText = getScopedTotalUddoktaCount();
                if(c1) c1.innerText = ownRows.filter(r => String(r.date || '').slice(0,7) === month).length;
                if(c2) c2.innerText = ownRows.filter(r => String(r.date || '') === today).length;
                return;
            }

            // DSS VISIT: only submissions made from DSS login IDs.
            if(mode === 'dss') {
                let selectedDss = String((document.getElementById('filter-dss') || {}).value || '').trim();
                if(info.role === 'DSS') selectedDss = String(info.dssName || '').trim();
                let rows = (reportsData || []).filter(r => isDssLoginUser(r.user));
                if(info.role === 'DSS') {
                    const me = String(currentUser || '').trim().toLowerCase();
                    rows = rows.filter(r => String(r.user || '').trim().toLowerCase() === me);
                } else if(selectedDss) {
                    rows = rows.filter(r => dssLoginMatchesName(r.user, selectedDss));
                }
                const dssSelect = document.getElementById('filter-dss');
                let label = '';
                if(info.role === 'DSS') label = String(currentUser || '').trim();
                else if(dssSelect && dssSelect.value) label = (dssSelect.options[dssSelect.selectedIndex] || {}).text || dssSelect.value;
                if(l1) l1.innerText = label ? `DSS Total Visit (${label}) - Month` : 'DSS Total Visit (Month)';
                if(l2) l2.innerText = label ? `DSS Today Visit (${label})` : 'DSS Today Visit';
                if(c0) c0.innerText = getReportMasterUddoktaCount();
                if(c1) c1.innerText = rows.filter(r => String(r.date || '').slice(0,7) === month).length;
                if(c2) c2.innerText = rows.filter(r => String(r.date || '') === today).length;
                return;
            }

            // DSO VISIT: only submissions made from DSO login IDs.
            if(mode === 'dso' || mode === 'dso-wise') {
                let selectedDso = normalizeScopeWallet((document.getElementById('filter-dso') || {}).value || '');
                let selectedDss = String((document.getElementById('filter-dss') || {}).value || '').trim();
                if(info.role === 'DSO') selectedDso = normalizeScopeWallet(info.dsoWallet || currentUser || '');
                if(info.role === 'DSS') selectedDss = String(info.dssName || '').trim();
                let rows = (reportsData || []).filter(r => {
                    const rawUser = String(r.user || '').trim();
                    const ru = normalizeScopeWallet(rawUser);
                    const rw = normalizeScopeWallet(r.dsoWallet || r.dsoNumber);
                    return isDsoSubmittedReport(r) && (!rw || ru === rw);
                });
                if(selectedDss) {
                    const allowed = getAssignedDsoWalletsForDss(selectedDss);
                    rows = rows.filter(r => allowed.has(normalizeScopeWallet(r.dsoWallet || r.dsoNumber)));
                }
                if(selectedDso) rows = rows.filter(r => normalizeScopeWallet(r.dsoWallet || r.dsoNumber) === selectedDso);
                const idLabel = selectedDso || (selectedDss || 'All DSO');
                if(l1) l1.innerText = `DSO Total Visit (${idLabel}) - Month`;
                if(l2) l2.innerText = `DSO Today Visit (${idLabel})`;
                if(c0) c0.innerText = getReportMasterUddoktaCount();
                if(c1) c1.innerText = rows.filter(r => String(r.date || '').slice(0,7) === month).length;
                if(c2) c2.innerText = rows.filter(r => String(r.date || '') === today).length;
                return;
            }

            const visible = (reportsData || []).filter(canSeeReport);
            if(l1) l1.innerText = 'Total Visit (Month)';
            if(l2) l2.innerText = 'Today Visit';
            if(c0) c0.innerText = getReportMasterUddoktaCount();
            if(c1) c1.innerText = visible.filter(r => String(r.date || '').slice(0,7) === month).length;
            if(c2) c2.innerText = visible.filter(r => String(r.date || '') === today).length;
        }

                function renderReports() {
            const tableBody=document.getElementById('reports-table-body');
            if(!tableBody) return;
            if (!document.getElementById('view-daily')?.classList.contains('active')) return;
            tableBody.innerHTML='';
            const role=getRoleInfo();
            setupReportTypeFilter();
            populateDsoFilter();
            updateVisitMenuForRole();
            const labels=getVisitModeLabel();
            const title=document.getElementById('visit-report-title');
            const sub=document.getElementById('visit-report-subtitle');
            if(title) title.innerText=labels[0];
            if(sub) sub.innerText=labels[1];
            const fd=(document.getElementById('filter-date')||{}).value||'';
            const fm=(document.getElementById('filter-month')||{}).value||getDhakaToday().slice(0,7);
            const fds=normalizeScopeWallet((document.getElementById('filter-dso')||{}).value||'');
            let fdss=((document.getElementById('filter-dss')||{}).value||'').toUpperCase();
            if(visitReportMode==='dss' && role.role==='DSS') fdss=String(role.dssName||'').toUpperCase();
            const fq=((document.getElementById('filter-search')||{}).value||'').trim().toUpperCase();
            const frt=(document.getElementById('filter-report-type')||{}).value||'all';
            if(role.role==='DSS') fdss=String(role.dssName||'').toUpperCase();
            let base=getVisitRowsForMode();
            const rows=base.filter(r=>{
                // Defense-in-depth for DSO Visit Report: only DSO-login submissions.
                if (visitReportMode==='dso' || visitReportMode==='dso-wise') {
                    const rawUser = String(r.user || r.submittedBy || r.createdBy || '').trim();
                    const ru = normalizeScopeWallet(rawUser);
                    // Current + legacy DSO submissions are accepted through one canonical check.
                    if (!isDsoSubmittedReport(r)) return false;
                    if (role.role === 'DSO' && ru !== normalizeScopeWallet(role.dsoWallet || currentUser || '')) return false;
                }
                // Month-wise filter applies to every report mode.
                if(fm && String(r.date||'').slice(0,7)!==fm) return false;
                if(visitReportMode==='dso-wise' && !String(r.dssName||'').trim()) return false;
                if(visitReportMode==='my' && String(r.user||'').trim().toLowerCase()!==String(currentUser||'').trim().toLowerCase()) return false;
                if(frt !== 'all' && getReportType(r) !== frt) return false;
                // Date-wise filter applies to every report mode. Leave Date blank for whole-month view.
                if(fd && String(r.date||'')!==fd) return false;

                // DSO filter is only meaningful in DSO Visit.
                if((visitReportMode==='dso' || visitReportMode==='dso-wise') && fds && normalizeScopeWallet(r.dsoWallet||r.dsoNumber)!==fds) return false;

                // DSS Visit Report: selected DSS means ONLY that DSS LOGIN ID's own submissions.
                if(visitReportMode==='dss'){
                    const ru = String(r.user || '').trim().toLowerCase();
                    if(!isDssLoginUser(ru)) return false;
                    if(role.role === 'DSS' && ru !== String(currentUser || '').trim().toLowerCase()) return false;
                    if(fdss && !dssLoginMatchesName(ru, fdss)) return false;
                }

                // DSO Visit Report:
                // Selecting a DSS means ONLY that DSS's assigned DSO reports.
                if((visitReportMode==='dso' || visitReportMode==='dso-wise') && fdss){
                    const assigned = getAssignedDsoWalletsForDss(fdss);
                    const rw = normalizeScopeWallet(r.dsoWallet || r.dsoNumber);
                    if(!assigned.has(rw)) return false;
                }

                // Admin All Visit Report keeps the DSS filter.
                if(visitReportMode==='all' && role.role==='Admin' && fdss && !String(r.dssName||'').toUpperCase().includes(fdss)) return false;
                if(fq && !(String(r.uddoktaName||'').toUpperCase().includes(fq)||String(r.uddoktaNumber||'').toUpperCase().includes(fq))) return false;
                return true;
            });
            const keys=new Set();
            const visitCounts=new Map();
            rows.forEach(r=>{ const k=normalizeUddoktaNumber(r.uddoktaNumber||'')||String(r.uddoktaName||'').trim().toUpperCase(); if(k){keys.add(k);visitCounts.set(k,(visitCounts.get(k)||0)+1);} });
            const totalU=document.getElementById('report-total-uddokta'); if(totalU) totalU.innerText=getReportMasterUddoktaCount();
            updateDmAdminReportCards();
            if(!rows.length){ tableBody.innerHTML='<tr><td colspan="11" class="empty-state">No visit data found</td></tr>'; return; }
            rows.sort((a,b)=>Number(b.timestamp||0)-Number(a.timestamp||0));
            const reportFragment = document.createDocumentFragment();
            rows.forEach(r=>{
                const tr=document.createElement('tr');
                const idx=reportsData.indexOf(r);
                const reportKey = String(r.reportId || r.id || '');
                const isDss = false;
                const reviewHtml = isDss && reportKey && (r.festoonStatus==='Not OK'||r.bannerStatus==='Not OK'||r.fileStatus==='Not OK') ? `<div class="review-grid">${r.festoonStatus==='Not OK'?`<button class="btn btn-sm" onclick="updateVisitCheck('${reportKey}','OK','festoonStatus')">✓ Festoon OK</button>`:''}${r.bannerStatus==='Not OK'?`<button class="btn btn-sm" onclick="updateVisitCheck('${reportKey}','OK','bannerStatus')">✓ Banner OK</button>`:''}${r.fileStatus==='Not OK'?`<button class="btn btn-sm" onclick="updateVisitCheck('${reportKey}','OK','fileStatus')">✓ File OK</button>`:''}</div>` : `<span>${escapeMorningHtml(r.reviewStatus||'Pending')}</span>`;
                const updatedText = r.reviewUpdatedAt ? `<div class="review-update">Updated: ${escapeMorningHtml(r.reviewUpdatedAt)}${r.reviewUpdatedBy?' · '+escapeMorningHtml(r.reviewUpdatedBy):''}</div>` : '';
                tr.innerHTML=`<td data-label="Visit Time">${r.visitTime||(r.timestamp?new Date(r.timestamp).toLocaleString('en-GB',{timeZone:'Asia/Dhaka',hour12:true}):'')}</td><td data-label="DSO">${escapeMorningHtml(r.dsoWallet||r.dsoNumber||'')}</td><td data-label="Uddokta Name">${escapeMorningHtml(r.uddoktaName||'')}</td><td data-label="Uddokta Number">${escapeMorningHtml(r.uddoktaNumber||'')}</td><td data-label="Festoon">${escapeMorningHtml(r.festoonStatus||'Pending')}</td><td data-label="Banner">${escapeMorningHtml(r.bannerStatus||'Pending')}</td><td data-label="File">${escapeMorningHtml(r.fileStatus||'Pending')}</td><td data-label="Review" data-wide="1">${reviewHtml}${updatedText}</td><td data-label="Location" data-wide="1"><small>${escapeMorningHtml(r.locationName||r.gps||'')}</small></td><td data-label="Photo">${(r.photo||r.hasPhoto)?`<button class="mobile-photo-btn" onclick="showVisitDetails(${idx})">Photo</button>`:'—'}</td><td data-label="Details"><button class="detail-btn" onclick="showVisitDetails(${idx})">View</button></td>`;
                reportFragment.appendChild(tr);
            });
            tableBody.replaceChildren(reportFragment);
        }

        const visitCheckLabels = {festoonStatus:'Festoon',bannerStatus:'Banner',fileStatus:'File'};
        function buildReviewNotice(reportId,report){
            const items=Object.keys(visitCheckLabels).filter(k=>report[k]==='Not OK');
            const wallet=report.dsoWallet||report.dsoNumber||'';
            return {id:String(reportId),reportId:String(reportId),type:'VISIT_NOT_OK',title:'Visit Report: Not OK',
                message:items.map(k=>visitCheckLabels[k]+': Not OK').join(' · '),items,
                uddoktaName:report.uddoktaName||'',uddoktaNumber:report.uddoktaNumber||'',
                dssName:resolveDssName(getDssNameForWallet(wallet)||report.dssName||''),dsoWallet:wallet,
                date:report.date||'',createdAt:firebase.database.ServerValue.TIMESTAMP,resolved:false,
                resolvedAt:'',resolvedBy:'',itemReplies:{}};
        }
        async function createReviewNotice(reportId,report){
            await db.ref('visit_notices/'+reportId).set(buildReviewNotice(reportId,report));
        }
        function canHandleNotice(n){
            const role=getRoleInfo();
            if(['Admin','DM'].includes(role.role))return true;
            if(role.role==='DSO')return normalizeScopeWallet(n.dsoWallet||'')===normalizeScopeWallet(role.dsoWallet);
            if(role.role==='DSS')return String(resolveDssName(getDssNameForWallet(n.dsoWallet)||n.dssName||'')).trim().toUpperCase()===String(role.dssName||'').trim().toUpperCase();
            return false;
        }

        function canHandleUserUpdate(n) {
            // DSO receives only updates for its own DSO wallet.
            const role = getRoleInfo();
            if (role.role !== 'DSO') return false;
            return normalizeScopeWallet(n.dsoWallet || n.dsoNumber || '') === normalizeScopeWallet(role.dsoWallet);
        }

        function listenNotices() {
            if (!db) return;
            db.ref('visit_notices').on('value', snap => {
                window.visitNotices = snap.val() || {};
                const signature=Object.values(window.visitNotices).filter(canHandleNotice).map(n=>n.id+':'+JSON.stringify(n.itemReplies||{})).sort().join('|');
                const owner=String(currentUser||'');
                if(window.__visitNoticeOwner===owner && window.__visitNoticeSignature!==undefined && window.__visitNoticeSignature!==signature) showAlert('Visit notification এসেছে। Notice খুলে Not OK বিষয় বা DSO reply দেখুন।','success');
                window.__visitNoticeOwner=owner;window.__visitNoticeSignature=signature;
                renderNotices();
            }, err => console.warn('Visit notice sync error:', err));
        }

        function getUserUpdatePath() {
            const role = getRoleInfo();
            if (role.role !== 'DSO') return '';
            return 'user_updates/' + normalizeScopeWallet(role.dsoWallet);
        }

        function listenUserUpdateNotices() {
            if (!db) return;
            const path = getUserUpdatePath();
            if (!path) return;
            db.ref(path).off();
            db.ref(path).on('value', snap => {
                const data = snap.val() || {};
                window.userUpdateNotices = data;
                renderNotices();

                const items = Object.values(data).sort((a,b)=>Number(b.createdAt||0)-Number(a.createdAt||0));
                const newest = items[0];
                if (newest && newest.id && !window.__lastUserUpdateKeys[path]) {
                    window.__lastUserUpdateKeys[path] = newest.id;
                } else if (newest && newest.id && window.__lastUserUpdateKeys[path] !== newest.id) {
                    window.__lastUserUpdateKeys[path] = newest.id;
                    showAlert('আপনার Visit Report update হয়েছে. Notice খুলে বিস্তারিত দেখুন।', 'success');
                }
                updateNoticeNavBadge();
            }, err => console.warn('User update sync error:', err));
        }

        function updateNoticeNavBadge(){
            const badge=document.getElementById('notice-badge');if(!badge)return;
            const role=getRoleInfo();
            let count=Object.values(window.visitNotices||{}).filter(canHandleNotice).filter(n=>!n.resolved||Object.values(n.itemReplies||{}).some(r=>!((r.readBy||{})[currentUser]))).length;
            if(role.role==='DSO')count+=Object.values(window.userUpdateNotices||{}).filter(canHandleUserUpdate).filter(n=>!n.read).length;
            badge.innerText=String(count);badge.classList.toggle('hidden',count<1);
        }
        function renderNotices(){
            const box=document.getElementById('notice-list');if(!box)return;
            const role=getRoleInfo(),esc=escapeMorningHtml;
            const notices=Object.values(window.visitNotices||{}).filter(canHandleNotice).sort((a,b)=>Number(b.createdAt||0)-Number(a.createdAt||0));
            let html=notices.map(n=>{
                const items=Array.isArray(n.items)?n.items:Object.keys(visitCheckLabels);
                const rows=items.map(field=>{
                    if(!visitCheckLabels[field])return '';
                    const reply=(n.itemReplies||{})[field];
                    const action=role.role==='DSO'&&!reply&&!n.resolved?`<div style="display:flex;gap:6px;align-items:center;margin-top:6px"><input type="date" id="notice-date-${esc(n.id)}-${field}" value="${getDhakaToday()}" max="${getDhakaToday()}" style="width:145px;min-height:34px;font-size:12px"><button class="btn btn-sm" onclick="replyVisitNotice('${esc(n.id)}','${field}',this)">✓ ${visitCheckLabels[field]} OK</button></div>`:'';
                    return `<div class="review-update"><b>${visitCheckLabels[field]}: ${reply?'OK':'Not OK'}</b>${reply?` · ঠিক করার তারিখ: ${esc(reply.completedDate)} · DSO: ${esc(reply.by)} · Reply: ${esc(reply.repliedAt)}`:''}${action}</div>`;
                }).join('');
                const unread=Object.values(n.itemReplies||{}).some(r=>!((r.readBy||{})[currentUser]));
                return `<div class="notice-item ${!n.resolved||unread?'unread':''}"><b>🔔 ${esc(n.title||'Visit Report: Not OK')}</b><div class="review-update">${esc(n.uddoktaName||'')} (${esc(n.uddoktaNumber||'')}) · Visit: ${esc(n.date||'')} · DSO: ${esc(n.dsoWallet||'')} · DSS: ${esc(n.dssName||'')}</div><div class="review-update">${esc(n.message||'')}</div>${rows}${n.resolved?'<div class="review-update">✓ সব বিষয় OK</div>':''}${unread&&role.role!=='DSO'?`<button class="btn btn-sm" onclick="markVisitReplyRead('${esc(n.id)}')">✓ Reply পড়েছি</button>`:''}</div>`;
            }).join('');
            if(role.role==='DSO')html+=Object.values(window.userUpdateNotices||{}).filter(canHandleUserUpdate).sort((a,b)=>Number(b.createdAt||0)-Number(a.createdAt||0)).map(n=>`<div class="notice-item ${n.read?'':'unread'}"><b>Visit Report Updated</b><div class="review-update">${esc(n.message||'')} · ${esc(n.updatedAt||'')} · ${esc(n.updatedBy||'')}</div><button class="btn btn-sm" onclick="markUserUpdateRead('${esc(n.id)}')">✓ Mark as read</button></div>`).join('');
            box.innerHTML=html||'<div class="card empty-state">কোনো notification নেই।</div>';updateNoticeNavBadge();
        }
        async function markVisitReplyRead(id){
            const n=(window.visitNotices||{})[id];if(!db||!n||!canHandleNotice(n))return;
            const updates={};Object.keys(n.itemReplies||{}).forEach(k=>updates['visit_notices/'+id+'/itemReplies/'+k+'/readBy/'+currentUser]=true);
            if(Object.keys(updates).length)await db.ref().update(updates);
        }
        async function replyVisitNotice(id,field,button){
            const n=(window.visitNotices||{})[id],role=getRoleInfo();
            if(!db||!n||role.role!=='DSO'||!canHandleNotice(n)||!visitCheckLabels[field]||!Array.isArray(n.items)||!n.items.includes(field)||n.resolved||(n.itemReplies||{})[field])return;
            const date=document.getElementById('notice-date-'+id+'-'+field)?.value||'';
            if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>getDhakaToday()||date<String(n.date||'')){showAlert('Visit-এর দিন থেকে আজকের মধ্যে ঠিক করার তারিখ দিন।','error');return;}
            if(button)button.disabled=true;
            const when=new Date().toLocaleString('en-GB',{timeZone:'Asia/Dhaka',hour12:true});
            const reply={completedDate:date,repliedAt:when,by:String(currentUser),dsoWallet:role.dsoWallet,readBy:{[currentUser]:true}};
            const allDone=n.items.every(k=>k===field||(n.itemReplies||{})[k]);
            const changes={[field]:'OK',reviewUpdatedAt:when,reviewUpdatedBy:String(currentUser),[field+'ResolvedDate']:date};
            if(allDone)changes.reviewStatus='DSO OK';
            const updates={};
            for(const root of ['visit_reports','visit_reports_index'])for(const [key,value]of Object.entries(changes))updates[root+'/'+n.reportId+'/'+key]=value;
            updates['visit_notices/'+id+'/itemReplies/'+field]=reply;
            if(allDone)for(const [key,value]of Object.entries({resolved:true,resolvedAt:when,resolvedBy:String(currentUser)}))updates['visit_notices/'+id+'/'+key]=value;
            updates.dms_live_update_signal={type:'visit-reply',revision:Date.now(),reportId:n.reportId};
            try{await db.ref().update(updates);showAlert(visitCheckLabels[field]+' OK ও তারিখ save হয়েছে। DSS, DM ও Admin উত্তর পাবেন।','success');}
            catch(e){showAlert('Reply save হয়নি: '+e.message,'error');}
            finally{if(button)button.disabled=false;}
        }

        async function markUserUpdateRead(id) {
            const path = getUserUpdatePath();
            if (!path || !id || !db) return;
            try {
                await db.ref(path + '/' + id).update({read:true, readAt:new Date().toLocaleString('en-GB',{timeZone:'Asia/Dhaka',hour12:true})});
            } catch(e) { console.warn('Could not mark update read:', e); }
        }

        async function notifyReportOwner(reportId, report, changedFields, actor) {
            if (!db || !report) return;
            const dsoWallet = report.dsoWallet || report.dsoNumber || '';
            const walletKey = normalizeScopeWallet(dsoWallet);
            if (!walletKey) return;
            const ref = db.ref('user_updates/' + walletKey).push();
            const now = new Date();
            const nowText = now.toLocaleString('en-GB',{timeZone:'Asia/Dhaka',hour12:true});
            const fields = Array.isArray(changedFields) ? changedFields.filter(Boolean) : [];
            await ref.set({
                id: ref.key,
                reportId: String(reportId),
                dsoWallet: String(dsoWallet),
                dsoNumber: String(report.dsoNumber || ''),
                date: String(report.date || ''),
                uddoktaName: String(report.uddoktaName || ''),
                uddoktaNumber: String(report.uddoktaNumber || ''),
                title: 'Visit Report Updated',
                message: 'আপনার Visit Report-এ update করা হয়েছে। Notice খুলে পরিবর্তনগুলো দেখুন।',
                changedFields: fields,
                updatedBy: String(actor || 'Admin/DSS'),
                updatedAt: nowText,
                createdAt: firebase.database.ServerValue.TIMESTAMP,
                read: false,
                readAt: ''
            });
        }

        function resolveVisitNotice(){ switchTab('notices'); }
        function updateVisitCheck(){ switchTab('notices'); }


        const visitPhotoMemoryCache = new Map();
        function compressStoredVisitPhoto(dataUrl, maxW=480, maxH=640, quality=0.48) {
            return new Promise(resolve => {
                if (!dataUrl || !String(dataUrl).startsWith('data:image/')) return resolve(dataUrl || '');
                const img = new Image();
                img.onload = () => {
                    try {
                        const scale = Math.min(1, maxW/img.width, maxH/img.height);
                        if (scale >= 1 && String(dataUrl).length <= 135000) return resolve(dataUrl);
                        const c = document.createElement('canvas');
                        c.width = Math.max(1, Math.round(img.width*scale));
                        c.height = Math.max(1, Math.round(img.height*scale));
                        const x = c.getContext('2d',{alpha:false});
                        x.imageSmoothingEnabled=true; x.imageSmoothingQuality='high';
                        x.drawImage(img,0,0,c.width,c.height);
                        let q=quality, out=c.toDataURL('image/jpeg',q);
                        while(out.length>135000 && q>0.30){ q-=0.06; out=c.toDataURL('image/jpeg',q); }
                        resolve(out);
                    } catch(e){ resolve(dataUrl); }
                };
                img.onerror=()=>resolve(dataUrl);
                img.src=dataUrl;
            });
        }
        async function loadVisitPhotoFast(r,slot){
            const id=String(r?.reportId||r?.id||'');if(!id||!slot||!canSeeReport(r))return;
            const generation=appSessionGeneration,token=kycPhotoViewToken;
            const valid=()=>generation===appSessionGeneration&&token===kycPhotoViewToken&&!!currentUser;
            const show=photo=>{if(!valid())return;slot.replaceChildren();if(!photo){slot.textContent='Photo not available';return;}const img=document.createElement('img');img.src=photo;img.className='detail-photo';img.alt='Visit Uddokta Photo';img.decoding='async';slot.appendChild(img);};
            if(visitPhotoMemoryCache.has(id)){show(visitPhotoMemoryCache.get(id));return;}
            slot.textContent='Loading photo...';
            try{
                let photo=await firebaseRestReadFresh('visit_report_photos/'+id);
                if(!photo)photo=await firebaseRestReadFresh('visit_reports/'+id+'/photo');
                if(!valid())return;
                if(photo){visitPhotoMemoryCache.set(id,photo);if(visitPhotoMemoryCache.size>30)visitPhotoMemoryCache.delete(visitPhotoMemoryCache.keys().next().value);}
                show(photo);
            }catch(e){if(valid())slot.textContent='Photo load failed. Please try again.';}
        }

        function showVisitDetails(index){kycPhotoViewToken++;
            const r=reportsData[index];
            if(!r||!canSeeReport(r))return;
            const modal=document.getElementById('visit-details-modal');
            const box=document.getElementById('visit-details-content');
            document.getElementById('visit-details-title').textContent='Visit Details';
            const time=r.visitTime||(r.timestamp?new Date(r.timestamp).toLocaleString('en-GB',{timeZone:'Asia/Dhaka',hour12:true}):'');
            box.innerHTML=`
                <div class="details-grid">
                    <div class="detail-box"><b>Visit Time</b><span>${escapeMorningHtml(time||'—')}</span></div>
                    <div class="detail-box"><b>DSO Wallet</b><span>${escapeMorningHtml(r.dsoWallet||r.dsoNumber||'—')}</span></div>
                    <div class="detail-box"><b>DSS Name</b><span>${escapeMorningHtml(r.dssName||'—')}</span></div>
                    <div class="detail-box"><b>Uddokta Name</b><span>${escapeMorningHtml(r.uddoktaName||'—')}</span></div>
                    <div class="detail-box"><b>Uddokta Number</b><span>${escapeMorningHtml(r.uddoktaNumber||'—')}</span></div>
                    <div class="detail-box"><b>Festoon</b><span>${r.festoonStatus||'Pending'}</span></div>
                    <div class="detail-box"><b>Banner</b><span>${r.bannerStatus||'Pending'}</span></div>
                    <div class="detail-box"><b>File</b><span>${r.fileStatus||'Pending'}</span></div>
                    <div class="detail-box"><b>Review Update</b><span>${escapeMorningHtml(r.reviewUpdatedAt||'—')}${r.reviewUpdatedBy?' · '+escapeMorningHtml(r.reviewUpdatedBy):''}</span></div>
                    <div class="detail-box" style="grid-column:1/-1"><b>Feedback</b><span>${escapeMorningHtml(r.feedback||'—')}</span></div>
                    <div class="detail-box" style="grid-column:1/-1"><b>Location</b><span>${escapeMorningHtml(r.locationName||r.gps||'—')}</span></div>
                </div>
                <div id="visit-detail-photo-slot">${r.photo?`<img src="${escapeMorningHtml(r.photo)}" class="detail-photo" alt="Visit Uddokta Photo" loading="eager" decoding="async">`:''}</div>`;
            modal.classList.remove('hidden');
            if (!r.photo && r.hasPhoto && db) {
                loadVisitPhotoFast(r, document.getElementById('visit-detail-photo-slot'));
            }
        }
        function closeVisitDetails(){kycPhotoViewToken++; document.getElementById('visit-details-modal')?.classList.add('hidden'); }

        let dashboardVisitChart = null;
let gpsRequestInFlight = null;
let lastGpsAt = 0;
let lastGpsCoords = '';
let renderReportsTimer = null;
let dashboardRenderTimer = null;
let firebaseListenersStarted = false;

        function getDhakaToday() {
            return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
        }

        function getDashboardChartRows() {
            const info = getRoleInfo();
            // Every logged-in user gets the same chart design; data remains permission-scoped.
            return reportsData.filter(canSeeReport);
        }

        function renderDashboardVisitChart() {
            const card = document.getElementById('dashboard-visit-chart-card');
            const canvas = document.getElementById('dashboard-visit-chart');
            const empty = document.getElementById('dashboard-chart-empty');
            if (!card || !canvas || !empty) return;

            if (typeof window.Chart === 'undefined') {
                card.classList.remove('hidden');
                canvas.style.display = 'none';
                empty.style.display = 'block';
                const fallbackRows = getDashboardChartRows();
                empty.innerText = fallbackRows.length
                    ? `Visit data loaded: ${fallbackRows.length}. Chart library unavailable; report data is ready.`
                    : 'No visit data found.';
                return;
            }

            const info = getRoleInfo();
            // Same chart is shown for Admin, DM, DSS and DSO. Only the data scope changes by permission.
            card.classList.remove('hidden');

            const from = (document.getElementById('dashboard-chart-from') || {}).value || '';
            const to = (document.getElementById('dashboard-chart-to') || {}).value || '';
            const rows = getDashboardChartRows().filter(r => {
                const d = String(r.date || '');
                if (!d) return false;
                if (from && d < from) return false;
                if (to && d > to) return false;
                return true;
            });

            // Per-day analytics: total visits, unique Uddokta, repeat visits, active DSO and visit rate.
            const byDate = {};
            rows.forEach(r => {
                const d = String(r.date || '');
                if (!byDate[d]) byDate[d] = { visits: 0, uddoktas: new Set(), dsos: new Set() };
                byDate[d].visits++;
                const uddoktaKey = String(r.uddoktaNumber || r.uddoktaName || '').trim().toUpperCase();
                if (uddoktaKey) byDate[d].uddoktas.add(uddoktaKey);
                const dsoKey = String(r.dsoWallet || r.dsoNumber || '').trim().toUpperCase();
                if (dsoKey) byDate[d].dsos.add(dsoKey);
            });

            const dates = Object.keys(byDate).sort();
            const labels = dates.map(d => {
                const parts = d.split('-');
                return parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : d;
            });
            const visitValues = dates.map(d => byDate[d].visits);
            const uddoktaValues = dates.map(d => byDate[d].uddoktas.size);
            const repeatValues = dates.map(d => Math.max(0, byDate[d].visits - byDate[d].uddoktas.size));
            const rateValues = dates.map(d => byDate[d].uddoktas.size ? +(byDate[d].visits / byDate[d].uddoktas.size * 100).toFixed(1) : 0);

            const totalVisits = rows.length;
            const uniqueAll = new Set();
            rows.forEach(r => {
                const k = String(r.uddoktaNumber || r.uddoktaName || '').trim().toUpperCase();
                if (k) uniqueAll.add(k);
            });
            const totalRepeat = Math.max(0, totalVisits - uniqueAll.size);
            const avgPerDay = dates.length ? (totalVisits / dates.length).toFixed(1) : '0';

            const setText = (id, value) => { const el = document.getElementById(id); if (el) el.innerText = value; };
            setText('chart-kpi-visits', totalVisits);
            setText('chart-kpi-uddokta', uniqueAll.size);
            setText('chart-kpi-repeat', totalRepeat);
            setText('chart-kpi-days', dates.length);
            setText('chart-kpi-avg', avgPerDay);

            const subtitle = document.getElementById('dashboard-chart-subtitle');
            if (subtitle) {
                subtitle.innerText = 'Visit trend, unique Uddokta, repeat visit and visit rate by date';
            }

            if (dashboardVisitChart) { dashboardVisitChart.destroy(); dashboardVisitChart = null; }
            if (!dates.length) {
                canvas.style.display = 'none';
                empty.style.display = 'block';
                return;
            }
            canvas.style.display = 'block';
            empty.style.display = 'none';

            const ctx = canvas.getContext('2d');
            const visitGradient = ctx.createLinearGradient(0, 0, 0, 300);
            visitGradient.addColorStop(0, 'rgba(37, 99, 235, 0.42)');
            visitGradient.addColorStop(1, 'rgba(37, 99, 235, 0.03)');
            const uddoktaGradient = ctx.createLinearGradient(0, 0, 0, 300);
            uddoktaGradient.addColorStop(0, 'rgba(16, 185, 129, 0.32)');
            uddoktaGradient.addColorStop(1, 'rgba(16, 185, 129, 0.03)');

            dashboardVisitChart = new Chart(ctx, {
                type: 'line',
                data: {
                    labels,
                    datasets: [
                        { label: 'Visit Count', data: visitValues, borderColor: '#2563eb', backgroundColor: visitGradient, tension: 0.28, fill: true, borderWidth: 3, pointRadius: 2, pointHoverRadius: 5, pointBackgroundColor: '#2563eb', pointBorderColor: '#fff', pointBorderWidth: 2 },
                        { label: 'Unique Uddokta', data: uddoktaValues, borderColor: '#10b981', backgroundColor: uddoktaGradient, tension: 0.28, fill: true, borderWidth: 3, pointRadius: 2, pointHoverRadius: 5, pointBackgroundColor: '#10b981', pointBorderColor: '#fff', pointBorderWidth: 2 },
                        { label: 'Repeat Visit', data: repeatValues, borderColor: '#f59e0b', backgroundColor: 'rgba(245,158,11,0.06)', tension: 0.28, fill: false, borderWidth: 3, pointRadius: 2, pointHoverRadius: 5, pointBackgroundColor: '#f59e0b', pointBorderColor: '#fff', pointBorderWidth: 2 },
                        { label: 'Visit Rate', data: rateValues, borderColor: '#8b5cf6', backgroundColor: 'rgba(139,92,246,0.05)', tension: 0.28, fill: false, borderWidth: 3, pointRadius: 2, pointHoverRadius: 5, pointBackgroundColor: '#8b5cf6', pointBorderColor: '#fff', pointBorderWidth: 2, yAxisID: 'rateAxis' }
                    ]
                },
                options: {
                    responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
                    plugins: {
                        legend: { display: true, position: 'top', labels: { usePointStyle: true, padding: 14, font: { weight: '700' } } },
                        tooltip: {
                            callbacks: {
                                title: function(items) { return items.length ? `Date: ${items[0].label}` : ''; },
                                label: function(context) {
                                    const value = context.parsed.y ?? 0;
                                    return context.dataset.label === 'Visit Rate' ? ` ${context.dataset.label}: ${value}%` : ` ${context.dataset.label}: ${value}`;
                                },
                                footer: function(items) {
                                    if (!items.length) return '';
                                    const index = items[0].dataIndex;
                                    const d = dates[index];
                                    return `Active DSO: ${byDate[d].dsos.size}`;
                                }
                            }
                        }
                    },
                    scales: {
                        x: { title: { display: true, text: 'Visit Date', font: { weight: '700' } }, grid: { display: false } },
                        y: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: 'Visit / Uddokta Count', font: { weight: '700' } } },
                        rateAxis: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false }, title: { display: true, text: 'Visit Rate (%)', font: { weight: '700' } }, ticks: { callback: v => v + '%' } }
                    }
                }
            });
        }

        function resetDashboardChartFilter() {
            const from = document.getElementById('dashboard-chart-from');
            const to = document.getElementById('dashboard-chart-to');
            if (from) from.value = '';
            if (to) to.value = '';
            renderDashboardVisitChart();
        }

        function updateDashboard(renderChart = true) {
            const visibleReports = reportsData.filter(canSeeReport);
            const totalEl = document.getElementById('total-visit-count');
            if(totalEl) totalEl.innerText = visibleReports.length;

            const today = getDhakaToday();
            const todayVisits = visibleReports.filter(r => r.date === today);
            const todayCount = todayVisits.length;

            const dashboardToday = document.getElementById('unique-visit-count');
            if(dashboardToday) dashboardToday.innerText = todayCount;

            const newVisitCount = document.getElementById('new-visit-today-count');
            // New Visit card: count ONLY today's visits submitted by the logged-in user.
            const currentUserKey = String(currentUser || '').trim().toLowerCase();
            const myTodayVisitCount = reportsData.filter(r =>
                r.date === today &&
                String(r.user || '').trim().toLowerCase() === currentUserKey
            ).length;
            if(newVisitCount) newVisitCount.innerText = myTodayVisitCount;

            // Total Uddokta always comes from the logged-in user's assigned master data.
            const totalUddoktaCount = getScopedTotalUddoktaCount();
            const dashboardTotalUddoktaEl = document.getElementById('dashboard-total-uddokta-count');
            if (dashboardTotalUddoktaEl) dashboardTotalUddoktaEl.innerText = totalUddoktaCount;

            const totalUddoktaEl = document.getElementById('new-visit-total-uddokta-count');
            if(totalUddoktaEl) totalUddoktaEl.innerText = totalUddoktaCount;

            const reportCount = document.getElementById('report-total-visit-count');
            if(reportCount) reportCount.innerText = visibleReports.length;

            if (renderChart) scheduleDashboardChartRender();
        }

        function showLoginAlert(msg, type) {
            const box = document.getElementById('login-alert');
            box.className = `alert alert-${type}`;
            box.innerText = msg;
            box.style.display = 'block';
        }

        // Bind login + form readiness only after the DOM exists.
        function initializeAuthAndFormUI() {
            const loginView = document.getElementById('view-login');
            const mainApp = document.getElementById('main-app');
            const userBar = document.getElementById('user-info-bar');
            const appNav = document.getElementById('app-nav');

            updateDmsPasskeyControls();
            void resumeDmsSession();

            // Show the sign-in screen until a saved session is verified.
            if (!currentUser) {
                closeMobileNav();
                if (loginView) {
                    loginView.classList.add('login-visible','active');
                    loginView.classList.remove('hidden');
                }
                if (mainApp) {
                    mainApp.classList.remove('app-visible');
                    mainApp.classList.add('hidden');
                }
                if (userBar) {
                    userBar.classList.remove('user-visible');
                    userBar.classList.add('hidden');
                }
                if (appNav) {
                    appNav.classList.remove('nav-visible');
                    appNav.classList.add('hidden');
                }
            }

            bindVisitFormCompletionListeners();

            const warmLoginSdk = () => {
                if (currentUser || loginInProgress) return;
                prepareDmsFirebaseSession().catch(() => {});
                if (supportsDmsPasskeys()) import('./assets/dms-passkey-browser.mjs?build='+encodeURIComponent(deployedRevision||'')).catch(() => {});
            };
            loginView?.addEventListener('focusin', warmLoginSdk);
            // Start authentication preparation as soon as the login screen is ready,
            // including password-manager/autofill users who never focus an input.
            // A saved session's restore remains exclusive (warmLoginSdk checks loginInProgress).
            warmLoginSdk();

            const u = document.getElementById('login-user');
            if (u && !u.dataset.enterBound) {
                u.dataset.enterBound = '1';
                const previewTheme = () => window.DmsTheme?.preview(normalizeLoginUserId(u.value));
                u.addEventListener('input', previewTheme);
                u.addEventListener('change', previewTheme);
                u.addEventListener('keydown', e => {
                    if (e.key === 'Enter' && !e.isComposing) {
                        e.preventDefault();
                        document.getElementById('login-pass')?.focus();
                    }
                });
            }

            const p = document.getElementById('login-pass');
            if (p && !p.dataset.enterBound) {
                p.dataset.enterBound = '1';
                p.addEventListener('keydown', e => {
                    if (e.key === 'Enter' && !e.isComposing) {
                        e.preventDefault();
                        document.getElementById('login-button')?.focus();
                    }
                });
            }

            try { updateVisitSubmitState(); } catch (e) {}
        }

        // Mobile-safe logout. A swipe/drag must never trigger logout.
        // Logout is accepted only when the interaction starts on the Logout button,
        // stays within a small movement threshold, and ends as a genuine click/tap.
        function bindSafeLogoutButton() {
            const btn = document.getElementById('sidebar-logout');
            if (!btn || btn.dataset.safeLogoutBound === '1') return;
            btn.dataset.safeLogoutBound = '1';

            let activePointerId = null;
            let startX = 0, startY = 0;
            let moved = false;
            let lastScrollAt = 0;
            const MOVE_LIMIT = 18;

            // Capturing scroll also covers the independently scrolling mobile sidebar.
            document.addEventListener('scroll', () => { lastScrollAt = Date.now(); moved = true; }, {capture:true,passive:true});

            btn.addEventListener('pointerdown', function(e) {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                activePointerId = e.pointerId;
                startX = e.clientX;
                startY = e.clientY;
                moved = false;
            }, {passive:true});

            btn.addEventListener('pointermove', function(e) {
                if (activePointerId !== e.pointerId) return;
                if (Math.abs(e.clientX - startX) > MOVE_LIMIT ||
                    Math.abs(e.clientY - startY) > MOVE_LIMIT) moved = true;
            }, {passive:true});

            btn.addEventListener('pointercancel', function(e) {
                if (activePointerId === e.pointerId) {
                    activePointerId = null;
                    moved = true;
                }
            }, {passive:true});

            btn.addEventListener('pointerup', function(e) {
                if (activePointerId !== e.pointerId) return;
                const dx = Math.abs(e.clientX - startX);
                const dy = Math.abs(e.clientY - startY);
                if (dx > MOVE_LIMIT || dy > MOVE_LIMIT) moved = true;
                activePointerId = null;
            }, {passive:true});

            // Logout happens only on the browser's completed click—not pointerup.
            // Any recent scroll/swipe cancels that click. Keyboard clicks remain valid.
            btn.addEventListener('click', function(e) {
                const keyboardClick = e.detail === 0;
                const blockedByGesture = moved || (Date.now() - lastScrollAt) < 450;
                moved = false;
                if (!keyboardClick && blockedByGesture) {
                    e.preventDefault();
                    e.stopPropagation();
                    return;
                }
                e.preventDefault();
                e.stopPropagation();
                if (!currentUser) return;
                logout();
            }, true);
        }

        // Stop the mobile browser's pull-to-refresh at the top of the app. A native
        // page reload would otherwise clear the in-memory login and look like logout.
        function preventMobilePullToRefresh() {
            if (document.documentElement.dataset.pullRefreshGuard === '1') return;
            document.documentElement.dataset.pullRefreshGuard = '1';
            let startY = 0;
            document.addEventListener('touchstart', e => {
                if (e.touches.length === 1) startY = e.touches[0].clientY;
            }, {passive:true});
            document.addEventListener('touchmove', e => {
                if (!document.body.classList.contains('app-logged-in') || e.touches.length !== 1) return;
                const top = Math.max(document.documentElement.scrollTop || 0, document.body.scrollTop || 0, window.scrollY || 0);
                if (top <= 0 && e.touches[0].clientY > startY + 6) e.preventDefault();
            }, {passive:false});
        }

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initializeAuthAndFormUI, { once:true });
        } else {
            initializeAuthAndFormUI();
        }

        // Submit state is updated by input/change/click events and by async GPS/camera
        // completion. A 500ms polling loop caused unnecessary CPU work and UI jank, so it
        // is intentionally removed.

        let submitReasonPopupTimer = null;
        function showAlert(msg, type) {
            // Errors/warnings are shown as a clear 3-second popup so the user always
            // knows exactly why Submit (or another action) could not continue.
            if (type === 'error') {
                const popup = document.getElementById('submit-reason-popup');
                const message = document.getElementById('submit-reason-message');
                if (popup && message) {
                    message.innerText = String(msg || 'Submit করা যায়নি। আবার চেষ্টা করুন।');
                    popup.classList.add('show');
                    if (submitReasonPopupTimer) clearTimeout(submitReasonPopupTimer);
                    submitReasonPopupTimer = setTimeout(() => {
                        popup.classList.remove('show');
                        submitReasonPopupTimer = null;
                    }, 3000);
                    return;
                }
            }
            const box = document.getElementById('alert-box');
            if (!box) return;
            box.className = `alert alert-${type}`;
            box.innerText = msg;
            box.style.display = 'block';
            setTimeout(() => { box.style.display = 'none'; }, 3000);
        }


/* ---- bundled inline script 3 ---- */
let pendingMorningExcel = null;
let fullMorningReport=null,fullAfternoonReport=null;
let currentMorningReport = {headers:[], rows:[], date:''};
let morningReportRealtimeRef = null;
let afternoonReportRealtimeRef = null;
let morningRealtimeToken = 0;
let afternoonRealtimeToken = 0;

function escapeMorningHtml(value){
    return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function normalMorningHeader(value){ return String(value || '').trim().toLowerCase().replace(/[\s_\-./()]+/g,''); }
function morningHeaderIndex(headers, aliases){
    const normalized = headers.map(normalMorningHeader);
    for(const alias of aliases){ const i = normalized.indexOf(normalMorningHeader(alias)); if(i >= 0) return i; }
    return -1;
}
const morningColumnMaps=new WeakMap();
function morningColumnMap(headers){
    if(morningColumnMaps.has(headers))return morningColumnMaps.get(headers);
    const result={
        dso: morningHeaderIndex(headers,['DSO Number','DSO Wallet','DSO','DSO ID','ডিএসও','ডিএসও নম্বর']),
        dss: morningHeaderIndex(headers,['DSS Name','DSS','DSS নাম']),
        agent: morningHeaderIndex(headers,['AGENT','Agent Number','Uddokta Number','Uddokta No','Uddokta Mobile','উদ্যোক্তা নম্বর','উদ্যোক্তা নাম্বার']),
        agentName: morningHeaderIndex(headers,['AGENTNAME','Agent Name','Uddokta Name','Outlet Name','উদ্যোক্তার নাম','উদ্যোক্তা নাম']),
        status: morningHeaderIndex(headers,['Uddokta Account Status','Agent Account Status','Account Status','Uddokta Status','Agent Status','Status','উদ্যোক্তা স্ট্যাটাস','অ্যাকাউন্ট স্ট্যাটাস']),
        mtdTxn: morningHeaderIndex(headers,['MTD_TXN','MTD Txn','MTD Transaction','MTD TXN Count','MTD Transaction Count']),
        mtdCashIn: morningHeaderIndex(headers,['MTD_CASH_IN','MTD Cash In','MTD CashIn']),
        mtdCashOut: morningHeaderIndex(headers,['MTD_CASH_OUT','MTD Cash Out','MTD CashOut']),
        islamicCico: morningHeaderIndex(headers,['MTD Islamic CICO','Islamic CICO','MTD Islamic Cico','Islamic Cash In Cash Out']),
        lastMonthTxn: morningHeaderIndex(headers,['LAST_MONTH_TXN','Last Month Transaction','Previous Month TXN','PREV_MONTH_TXN','LAST_MONTH_TOTAL_TXN','Last Month Lenden']),
        ltdTxn: morningHeaderIndex(headers,['LTD_TXN','LTD Txn','LTD Transaction','LTD TXN Count','LTD Transaction Count']),
        lastDayTxn: morningHeaderIndex(headers,['LAST_DAY_TXN','Last Day Txn','Last Day Transaction']),
        lastDayCashIn: morningHeaderIndex(headers,['LAST_DAY_CASH_IN','Last Day CI','Last Day Cash In Amount','Last Day CI Amt']),
        lastDayCashOut: morningHeaderIndex(headers,['LAST_DAY_CASH_OUT','Last Day CO','Last Day Cash Out Amount','Last Day CO Amt']),
        lastDayB2bs: morningHeaderIndex(headers,['LAST_DAY_B2BS','LAST_DAY_B2BS_AMT','LAST_DAY_B2BS_AMOUNT','LAST_DAY_B2B_SEND']),
        lastDayB2br: morningHeaderIndex(headers,['LAST_DAY_B2BR','LAST_DAY_B2BR_AMT','LAST_DAY_B2BR_AMOUNT','LAST_DAY_B2B_RECEIVE']),
        mtdB2bs: morningHeaderIndex(headers,['MTD_B2BS','MTD_B2BS_AMT','MTD_B2BS_AMOUNT','MTD_B2B_SEND']),
        mtdB2br: morningHeaderIndex(headers,['MTD_B2BR','MTD_B2BR_AMT','MTD_B2BR_AMOUNT','MTD_B2B_RECEIVE']),
        balance: morningHeaderIndex(headers,['BALANCE','Balance','Opening Balance','Morning Balance','E-Money Balance','E Money Balance','ব্যালেন্স'])
    };
    morningColumnMaps.set(headers,result);return result;
}
function morningRowIsActive(row,map){
    return map.status>=0&&String(row[map.status]??'').normalize('NFKC').trim().toUpperCase()==='ACTIVE';
}
function setMorningStatus(id, message, type){
    const el=document.getElementById(id); if(!el) return;
    el.textContent=message; el.classList.remove('ok','error'); if(type) el.classList.add(type);
}

// Large Excel reports are uploaded in parallel chunks. Firebase Realtime Database
// does not expose byte-progress for set(), and one large JSON write can be slow on
// mobile networks. Chunking shortens the wait while the small metadata write gives
// every connected user one clean realtime update after all chunks are ready.
async function saveReportInParallelChunks(reportType,payload,targetSnapshot){
    if(reportType==='morning'&&(!targetSnapshot||!/^\d{4}-\d{2}-\d{2}$/.test(targetSnapshot.date||'')||!Object.keys(targetSnapshot.groups||{}).length))throw Error('Morning achievement snapshot missing. Select the report date and upload again.');
    const rows=Array.isArray(payload.rows)?payload.rows:[];
    const chunkSize=400;
    const chunks=[];
    for(let i=0;i<rows.length;i+=chunkSize)chunks.push(rows.slice(i,i+chunkSize));
    const uploadId=String(Date.now())+'_'+Math.random().toString(36).slice(2,8);
    const chunkRoot=reportType+'_report_chunks/'+uploadId;
    if(uploadProgressTimer)clearInterval(uploadProgressTimer);uploadProgressTimer=null;
    const parts=(chunks.length?chunks:[[]]).map((chunk,index)=>({path:chunkRoot+'/chunk_'+index,body:JSON.stringify(chunk),loaded:0}));
    const dsoColumn=(payload.headers||[]).findIndex(header=>/^DSO(?:[ _-]*(?:WALLET|NUMBER|NO|ID))?$/i.test(String(header).trim()));
    if(dsoColumn>=0){
        const rowsByDso=new Map();
        for(const row of rows){
            const dso=normalizeScopeWallet(row[dsoColumn]);
            if(!/^8(?:0[1-9]|[1-9][0-9])$/.test(dso))continue;
            if(!rowsByDso.has(dso))rowsByDso.set(dso,[]);
            rowsByDso.get(dso).push(row);
        }
        for(const [dso,ownRows] of rowsByDso){
            parts.push({path:chunkRoot+'/by_dso/'+dso,body:JSON.stringify(ownRows),loaded:0});
        }
    }
    const totalBytes=Math.max(1,parts.reduce((n,x)=>n+x.body.length,0));
    const label=reportType==='morning'?'Morning Report Upload':'Afternoon/Evening Report Upload';
    const updateActual=()=>{const loaded=parts.reduce((n,x)=>n+x.loaded,0);paintUploadProgress(Math.min(95,5+Math.round((loaded/totalBytes)*90)),label);};
    await Promise.all(parts.map(part=>firebaseRestWrite(part.path,part.body,'PUT',(loaded,total)=>{part.loaded=total?Math.min(loaded,total):loaded;updateActual();})));
    const meta=Object.assign({},payload,{rows:[],chunked:true,chunkRoot,chunkCount:chunks.length,rowCount:rows.length,schemaVersion:3,dsoShards:dsoColumn>=0});
    paintUploadProgress(97,'Final data confirmation...');
    const savedResponse=targetSnapshot
      ? await firebaseRestWrite('',JSON.stringify({[reportType+'_report_current']:meta,['morning_report_chunks/by_date/'+targetSnapshot.date]:meta,['dms_target_tracking/'+targetSnapshot.date.slice(0,7)+'/history/'+targetSnapshot.date]:targetSnapshot.groups,...Object.fromEntries(Object.entries(targetSnapshot.metrics||{}).map(([metric,rows])=>['dms_target_tracking/'+targetSnapshot.date.slice(0,7)+'/metrics/'+metric+'/history/'+targetSnapshot.date,rows]))}),'PATCH')
      : await firebaseRestWrite(reportType+'_report_current',JSON.stringify(meta),'PUT');
    let savedMeta=meta;try{const response=JSON.parse(savedResponse);const parsed=targetSnapshot?response[reportType+'_report_current']:response;if(parsed&&Number.isFinite(Number(parsed.uploadedAt))&&Number(parsed.uploadedAt)>0)savedMeta=parsed;}catch(_){}
    if(!Number.isFinite(Number(savedMeta.uploadedAt))||Number(savedMeta.uploadedAt)<=0)savedMeta=Object.assign({},savedMeta,{uploadedAt:Date.now()});
    await firebaseRestWrite('dms_live_update_signal',JSON.stringify({type:reportType,revision:Date.now(),uploadId}),'PUT',null,8000).catch(e=>console.warn('Report saved; update signal unavailable:',e));
    paintUploadProgress(99,'Final data confirmation...');
    return Object.assign({},savedMeta,{rows});
}

async function firebaseRestWrite(path,body,method='PUT',onProgress,timeoutMs=45000){
    return retryDmsSessionWrite(()=>firebaseRestWriteOnce(path,body,method,onProgress,timeoutMs));
}
async function firebaseRestWriteOnce(path,body,method='PUT',onProgress,timeoutMs=45000){
    const requestUrl=await authenticatedDatabaseUrl(String(firebaseConfig.databaseURL).replace(/\/$/,'')+'/'+String(path||'').split('/').filter(Boolean).map(encodeURIComponent).join('/')+'.json');
    return new Promise((resolve,reject)=>{
        const clean=String(path||'').split('/').filter(Boolean).map(encodeURIComponent).join('/');
        const base=String(firebaseConfig.databaseURL||'').replace(/\/$/,'');
        const xhr=new XMLHttpRequest();
        xhr.open(method,requestUrl,true);
        xhr.setRequestHeader('Content-Type','application/json;charset=UTF-8');
        xhr.timeout=timeoutMs;
        if(xhr.upload&&onProgress)xhr.upload.onprogress=e=>onProgress(e.loaded,e.lengthComputable?e.total:body.length);
        xhr.onload=()=>{if(xhr.status>=200&&xhr.status<300)return resolve(xhr.responseText);const error=new Error('Server upload failed ('+xhr.status+')');error.status=xhr.status;reject(error);};
        xhr.onerror=()=>reject(new Error('Network upload failed'));
        xhr.ontimeout=()=>reject(new Error('Upload timeout. Internet connection check করুন।'));
        xhr.send(body);
    });
}

const resolvedChunkReports=new Map();
async function resolveChunkedReport(reportType,data){
    if(!data||!data.chunked||!data.chunkRoot)return data;
    const key=reportType+'|'+data.chunkRoot+'|'+data.uploadedAt+'|'+data.rowCount;
    if(resolvedChunkReports.has(key))return resolvedChunkReports.get(key);
    const task=fetchChunkedReport(reportType,data).catch(e=>{resolvedChunkReports.delete(key);throw e;});
    resolvedChunkReports.set(key,task);
    if(resolvedChunkReports.size>4)resolvedChunkReports.delete(resolvedChunkReports.keys().next().value);
    return task;
}
async function fetchChunkedReport(reportType,data){
    if(!data||!data.chunked||!data.chunkRoot)return data;
    const count=Math.max(0,Number(data.chunkCount||0));
    if(!count)return Object.assign({},data,{rows:[]});
    const expected=Math.max(0,Number(data.rowCount||0));
    for(let attempt=0;attempt<4;attempt++){
        const parts=await Promise.all(Array.from({length:count},(_,i)=>firebaseRestReadFresh(data.chunkRoot+'/chunk_'+i).catch(async err=>{
            if(!db)throw err;const snap=await Promise.race([db.ref(data.chunkRoot+'/chunk_'+i).once('value'),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Report chunk request timed out')),8000))]);return snap.val();
        })));
        const rows=[];parts.forEach(part=>{if(Array.isArray(part))rows.push(...part);else if(part&&typeof part==='object')Object.keys(part).sort((a,b)=>Number(a)-Number(b)).forEach(k=>rows.push(part[k]));});
        if(!expected||rows.length>=expected)return Object.assign({},data,{rows:expected?rows.slice(0,expected):rows});
        await new Promise(resolve=>setTimeout(resolve,300*(attempt+1)));
    }
    throw new Error('Complete report data has not reached this device yet. Retrying shortly.');
}

let uploadProgressTimer = null;
let uploadProgressValue = 0;
let uploadPopupTimer = null;
function ensureUploadProgressUI(){
    if(!document.getElementById('global-upload-progress-style')){
        const style=document.createElement('style');style.id='global-upload-progress-style';style.textContent=`
        #global-upload-progress{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:10020;width:min(92vw,440px);background:#fff;border:1px solid #cbd5e1;border-radius:14px;padding:14px 16px;box-shadow:0 12px 35px rgba(15,23,42,.24);display:none}
        #global-upload-progress .up-head{display:flex;justify-content:space-between;gap:12px;margin-bottom:9px;font-size:.9rem;font-weight:800;color:#0f172a}
        #global-upload-progress .up-track{height:14px;border-radius:999px;background:#e2e8f0;overflow:hidden}
        #global-upload-progress .up-fill{height:100%;width:0;background:linear-gradient(90deg,#0284c7,#16a34a);border-radius:999px;transition:width .18s ease}
        #global-upload-popup{position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:10030;max-width:92vw;background:#15803d;color:#fff;border-radius:12px;padding:13px 20px;box-shadow:0 10px 28px rgba(0,0,0,.25);font-weight:800;text-align:center;display:none}
        #global-upload-popup.error{background:#b91c1c}`;document.head.appendChild(style);
    }
    if(!document.getElementById('global-upload-progress')){
        const box=document.createElement('div');box.id='global-upload-progress';box.innerHTML='<div class="up-head"><span class="up-label">Uploading file...</span><span class="up-percent">0%</span></div><div class="up-track"><div class="up-fill"></div></div>';document.body.appendChild(box);
    }
    if(!document.getElementById('global-upload-popup')){const popup=document.createElement('div');popup.id='global-upload-popup';document.body.appendChild(popup);}
}
function paintUploadProgress(value,label){
    ensureUploadProgressUI();uploadProgressValue=Math.max(0,Math.min(100,Math.round(value)));
    const box=document.getElementById('global-upload-progress');box.style.display='block';
    if(label)box.querySelector('.up-label').textContent=label;
    box.querySelector('.up-percent').textContent=uploadProgressValue+'%';box.querySelector('.up-fill').style.width=uploadProgressValue+'%';
}
function beginUploadProgress(label){
    if(uploadProgressTimer)clearInterval(uploadProgressTimer);paintUploadProgress(3,label||'Uploading file...');
    uploadProgressTimer=setInterval(()=>{
        if(uploadProgressValue>=99)return;
        const step=uploadProgressValue<45?5:(uploadProgressValue<80?3:1);
        const next=Math.min(99,uploadProgressValue+step);
        const statusLabel=next>=95?'Server-এ data save হচ্ছে...':(label||'Uploading file...');
        paintUploadProgress(next,statusLabel);
    },280);
}
function showUploadPopup(message,isError=false){
    ensureUploadProgressUI();const popup=document.getElementById('global-upload-popup');if(uploadPopupTimer)clearTimeout(uploadPopupTimer);
    popup.textContent=message;popup.classList.toggle('error',!!isError);popup.style.display='block';
    uploadPopupTimer=setTimeout(()=>{popup.style.display='none';},2000);
}
function completeUploadProgress(message='Upload Successfully'){
    if(uploadProgressTimer)clearInterval(uploadProgressTimer);uploadProgressTimer=null;paintUploadProgress(100,'Upload complete');showUploadPopup('✅ '+message,false);
    setTimeout(()=>{const box=document.getElementById('global-upload-progress');if(box)box.style.display='none';},650);
}
function failUploadProgress(message='Upload failed'){
    if(uploadProgressTimer)clearInterval(uploadProgressTimer);uploadProgressTimer=null;const box=document.getElementById('global-upload-progress');if(box)box.style.display='none';showUploadPopup('❌ '+message,true);
}
function setMorningDefaultDates(){
    return;
}
function toggleReportsMenu(event){
    if(event){event.preventDefault();event.stopPropagation();}
    const panel=document.getElementById('reports-menu-panel'); if(!panel)return;
    const open=!panel.classList.contains('open');
    if(typeof closeVisitMenu==='function')closeVisitMenu();
    if(typeof closeKycMenu==='function')closeKycMenu();
    panel.classList.toggle('open',open);
}
function closeReportsMenu(){const panel=document.getElementById('reports-menu-panel');if(panel)panel.classList.remove('open');}
function reportsMenuAction(tab){
    const role=typeof getRoleInfo==='function'?getRoleInfo():{role:''};
    if(tab==='morning-upload' && role.role!=='Admin'){alert('Only Admin can upload the Morning Excel file.');return;}
    if(tab==='afternoon-upload' && role.role!=='Admin'){alert('Only Admin can upload the Afternoon/Evening Excel file.');return;}
    if(tab==='assignment-upload' && role.role!=='Admin'){alert('Only Admin can upload the DSS–DSO Assignment Excel file.');return;}
    closeReportsMenu(); setMorningDefaultDates();
    try{switchTab(tab);}catch(e){
        console.error('Report navigation error:',e);
        if(tab==='morning-report')setTimeout(()=>loadMorningReport(),0);
        if(tab==='afternoon-report')setTimeout(()=>loadAfternoonReport(),0);
    }
}
function updateMorningMenuAccess(){
    document.getElementById('mtd-degrowth-menu-btn')?.classList.toggle('hidden',!['Admin','DM','DSS','DSO'].includes(getRoleInfo().role));
    document.getElementById('monthly-performance-menu-btn')?.classList.toggle('hidden',!['Admin','DM','DSS','DSO'].includes(getRoleInfo().role));
    document.getElementById('nav-uploads')?.classList.toggle('hidden',getRoleInfo().role!=='Admin');
}
function clearMorningUpload(){
    pendingMorningExcel=null;
    const input=document.getElementById('morning-excel-file');if(input)input.value='';
    const btn=document.getElementById('btn-save-morning-excel');if(btn)btn.disabled=true;
    setMorningStatus('morning-upload-preview','Select an Excel file to preview.');
}
async function previewMorningExcel(input){
    pendingMorningExcel=null;
    const btn=document.getElementById('btn-save-morning-excel');if(btn)btn.disabled=true;
    const file=input&&input.files&&input.files[0];
    if(!file){clearMorningUpload();return;}
    setMorningStatus('morning-upload-preview','Loading Excel reader...');
    try{await ensureXlsxSdk();}catch(e){setMorningStatus('morning-upload-preview','Excel reader could not load. Check your internet connection.','error');return;}
    setMorningStatus('morning-upload-preview','Reading Excel file...');
    const reader=new FileReader();
    reader.onload=function(e){
        try{
            const wb=XLSX.read(e.target.result,{type:'array',cellDates:false,dense:true});
            const sheetName=wb.SheetNames[0]; if(!sheetName)throw new Error('No worksheet found.');
            const matrix=XLSX.utils.sheet_to_json(wb.Sheets[sheetName],{header:1,defval:'',raw:false,blankrows:false});
            if(matrix.length<2)throw new Error('The worksheet has no data rows.');
            const sourceWidth=matrix.reduce((width,row)=>Math.max(width,row.length),0);
            const headers=Array.from({length:sourceWidth},(_,i)=>String(matrix[0][i]??'').trim()||('Column '+(i+1)));
            const width=headers.length;
            const rows=matrix.slice(1).map(r=>headers.map((_,i)=>String((r||[])[i]??''))).filter(r=>r.some(Boolean));
            if(!rows.length)throw new Error('No valid data rows found.');
            const map=morningColumnMap(headers);
            const required=['dso','agent','agentName','mtdTxn','mtdCashIn','mtdCashOut','islamicCico','lastDayTxn','balance'];
            const missing=required.filter(k=>map[k]<0).map(k=>({dso:'DSO',agent:'AGENT',agentName:'AGENTNAME',mtdTxn:'MTD_TXN',mtdCashIn:'MTD_CASH_IN',mtdCashOut:'MTD_CASH_OUT',islamicCico:'MTD ISLAMIC CICO',lastDayTxn:'LAST_DAY_TXN',balance:'BALANCE'}[k]));
            if(missing.length)throw new Error('Required column missing: '+missing.join(', '));
            pendingMorningExcel={headers,rows,fileName:file.name,sheetName};
            setMorningStatus('morning-upload-preview',`Ready: ${file.name} • ${rows.length} rows • all ${headers.length} columns preserved`,'ok');
            if(btn)btn.disabled=false;
        }catch(err){setMorningStatus('morning-upload-preview','Could not read Excel: '+err.message,'error');}
    };
    reader.onerror=()=>setMorningStatus('morning-upload-preview','Could not read the selected file.','error');
    reader.readAsArrayBuffer(file);
}
async function saveMorningExcel(){
    const role=getRoleInfo();
    if(role.role!=='Admin'){alert('Only Admin can upload the Morning Excel file.');return;}
    if(!pendingMorningExcel){alert('Please select a valid Excel file first.');return;}
    if(!db || !window.firebase || !firebase.database){
        setMorningStatus('morning-upload-preview','Database is not connected. Check internet connection and try again.','error');
        return;
    }
    const reportDate=document.getElementById('morning-target-date').value;
    let date;try{date=DmsTargets.morningAsOf(reportDate);}catch(e){alert(e.message);return;}
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||reportDate>getDhakaToday()){alert('Select the correct Morning Report date.');return;}
    let groups, metrics;
    try{const map=morningColumnMap(pendingMorningExcel.headers);groups=DmsTargets.snapshot(pendingMorningExcel,map);metrics=DmsTargets.achievementMetrics(pendingMorningExcel,map);if(!Object.keys(groups).length)throw Error('No valid DSO rows found.');}catch(e){alert(e.message);return;}
    const btn=document.getElementById('btn-save-morning-excel');if(btn)btn.disabled=true;
    setMorningStatus('morning-upload-preview','Uploading morning data...');
    beginUploadProgress('Morning Report Upload');
    const uploadUser=currentUser,uploadGeneration=appSessionGeneration;
    const payload={headers:pendingMorningExcel.headers,rows:pendingMorningExcel.rows,fileName:pendingMorningExcel.fileName,sheetName:pendingMorningExcel.sheetName,reportDate,asOf:date,uploadedBy:String(currentUser||''),uploadedAt:firebase.database.ServerValue.TIMESTAMP,rowCount:pendingMorningExcel.rows.length,schemaVersion:2};
    // Publish the complete source report only after every data chunk has been saved.
    
    try{
        if(!await DmsTargets.privateStore())throw Error('Sign in again as Admin before uploading the Morning Report.');
        if(currentUser!==uploadUser||appSessionGeneration!==uploadGeneration)return;
        // Report metadata and all achievement snapshots must publish atomically.
        // Never report success with a source file saved but dashboard history omitted.
        const saved=await saveReportInParallelChunks('morning',payload,{date,groups,metrics});
        if(currentUser!==uploadUser||appSessionGeneration!==uploadGeneration)return;
        DmsTargets.invalidate?.();
        try{privateDataStorage.setItem('morning_report_current',JSON.stringify(saved));}catch(_){}applyMorningReportData(saved,'saved cloud');
        setMorningStatus('morning-upload-preview',`Upload successful. ${payload.rows.length} rows saved. Dashboard achievement updated through ${date}.`,'ok');
        completeUploadProgress('Morning Report uploaded successfully');
    }catch(err){
        failUploadProgress('Morning Report upload failed');
        setMorningStatus('morning-upload-preview','Upload failed: '+err.message,'error');
    }finally{if(btn)btn.disabled=false;}
}
function canSeeMorningRow(row, headers, role = getRoleInfo(), map = morningColumnMap(headers)){
    if(role.role==='Admin'||role.role==='DM')return true;
    if(role.role==='DSS')return false;
    if(role.role==='DSO')return map.dso>=0 && normalizeScopeWallet(row[map.dso])===normalizeScopeWallet(role.dsoWallet);
    return false;
}
const pendingReportCache=new Map(),writtenReportCache=new Map();
function scheduleReportCache(kind,data){
 if(writtenReportCache.get(kind)===data||pendingReportCache.get(kind)?.data===data)return;
 const job={data,user:currentUser};pendingReportCache.set(kind,job);
 const write=()=>{if(pendingReportCache.get(kind)!==job)return;pendingReportCache.delete(kind);if(!currentUser||currentUser!==job.user)return;try{privateDataStorage.setItem(kind+'_report_current',JSON.stringify(data));writtenReportCache.set(kind,data);}catch(_){}};
 if(typeof requestIdleCallback==='function')requestIdleCallback(write,{timeout:1500});else setTimeout(write,150);
}
function applyMorningReportData(data,source){
    if(!currentUser)return false;
    if(!data||!Array.isArray(data.headers)||!Array.isArray(data.rows))return false;
    if(isOlderUploadedReport(data,fullMorningReport))return false;
    fullMorningReport=data;
    scheduleReportCache('morning',data);
    const role=getRoleInfo(),map=morningColumnMap(data.headers);
    const scoped=data.rows.filter(row=>Array.isArray(row)&&canSeeMorningRow(row,data.headers,role,map));
    currentMorningReport={headers:data.headers,rows:scoped,fileName:data.fileName||'',uploadedBy:data.uploadedBy||'',uploadedAt:data.uploadedAt||0};
    populateMorningFilters();
    renderMorningReport();
    if(document.getElementById('view-dashboard')?.classList.contains('active'))window.DmsTargets?.loadCached();
    // Morning type is the authoritative type used by Afternoon/Evening.
    if(currentAfternoonReport&&Array.isArray(currentAfternoonReport.rows)&&currentAfternoonReport.rows.length)renderAfternoonReport();
    setMorningStatus('morning-report-status',`${scoped.length} rows updated in real time${data.fileName?' from '+data.fileName:''}${source?' • '+source:''}.`,'ok');
    return true;
}
function startMorningReportRealtime(){
    if(!db)return false;
    if(morningReportRealtimeRef)return true;
    const ref=db.ref('morning_report_current');
    morningReportRealtimeRef=ref;
    ref.on('value',snap=>{
        const raw=snap.val(),token=++morningRealtimeToken,user=currentUser,generation=appSessionGeneration;
        const valid=()=>user===currentUser&&generation===appSessionGeneration&&token===morningRealtimeToken;
        resolveChunkedReport('morning',raw).then(data=>{
            if(!valid())return;
            if(data&&Array.isArray(data.headers)&&Array.isArray(data.rows)){
                applyMorningReportData(data,'live cloud');
            }else{
                fullMorningReport=null;currentMorningReport={headers:[],rows:[]};try{privateDataStorage.removeItem('morning_report_current');}catch(_){}populateMorningFilters();renderMorningReport();renderAfternoonReport();
                setMorningStatus('morning-report-status','No Morning Excel file was found.','error');
            }
        }).catch(e=>{if(valid())setMorningStatus('morning-report-status','Morning data load failed: '+e.message,'error');});
    },e=>{ref.off();if(morningReportRealtimeRef===ref)morningReportRealtimeRef=null;setMorningStatus('morning-report-status','Live Morning Report connection failed: '+e.message,'error');});
    return true;
}
async function loadMorningReport(){
    const applyData=(data,source)=>{
        if(!data||!Array.isArray(data.headers)||!Array.isArray(data.rows))return false;
        return applyMorningReportData(data,source);
    };
    let cached=null;
    if(!fullMorningReport)try{cached=JSON.parse(privateDataStorage.getItem('morning_report_current')||'null');}catch(e){}
    const cacheShown=applyData(fullMorningReport||cached,fullMorningReport?'live memory':'cached');
    if(!cacheShown)setMorningStatus('morning-report-status','Loading latest Morning Report...');
    if(!db){
        if(!cacheShown){currentMorningReport={headers:[],rows:[]};renderMorningReport();setMorningStatus('morning-report-status','No Morning Excel file was found.','error');}
        return;
    }
    startMorningReportRealtime();
    startAfternoonReportRealtime();
    db?.refreshScopedReads?.('morning');
}
function parseMorningNumber(value){
    const cleaned=String(value??'').replace(/,/g,'').replace(/[^0-9.\-]/g,''); const n=Number(cleaned); return Number.isFinite(n)?n:0;
}
function formatMorningNumber(n){return Math.round(Number(n||0)).toLocaleString('en-IN',{minimumFractionDigits:0,maximumFractionDigits:0});}
const reportTableUi={morning:{sortKey:'lastMonthTxn',sortDir:-1},afternoon:{sortKey:'',sortDir:1}};
const reportRenderTimers={morning:0,afternoon:0};
function scheduleReportRender(report){
    clearTimeout(reportRenderTimers[report]);
    reportRenderTimers[report]=setTimeout(()=>{
        if(report==='morning')renderMorningReport();else renderAfternoonReport();
    },120);
}
function setReportTableSort(report,key){
    const state=reportTableUi[report];if(!state)return;
    if(state.sortKey===key)state.sortDir*=-1;else{state.sortKey=key;state.sortDir=1;}
    report==='morning'?renderMorningReport():renderAfternoonReport();
}
function clearReportTableFilters(report){
    const state=reportTableUi[report];if(!state)return;state.sortKey=report==='morning'?'lastMonthTxn':'';state.sortDir=report==='morning'?-1:1;
    report==='morning'?renderMorningReport():renderAfternoonReport();
}
function applyReportTableUi(report,rows,cols,isZeroRow,zeroTxn){
    const state=reportTableUi[report]||{sortKey:'',sortDir:1};let output=rows.slice();
    const sortCol=cols.find(c=>c.key===state.sortKey);if(sortCol)output.sort((a,b)=>{const av=sortCol.value(a),bv=sortCol.value(b),an=parseMorningNumber(av),bn=parseMorningNumber(bv),numeric=sortCol.number===true;if(sortCol.key==='lastMonthTxn'&&(av==='—'||bv==='—'))return Number(av==='—')-Number(bv==='—');const cmp=numeric?(an-bn):String(av).localeCompare(String(bv),undefined,{numeric:true,sensitivity:'base'});return cmp*state.sortDir;});
    // In Morning Report, the selected sort applies to every row.
    if(isZeroRow&&!(report==='morning'&&sortCol))output.sort((a,b)=>{const az=!!isZeroRow(a),bz=!!isZeroRow(b);return Number(bz)-Number(az)||(az&&bz&&zeroTxn?zeroTxn(b)-zeroTxn(a):0);});
    return output;
}
const reportPaging={morning:{page:1,size:25,signature:''},afternoon:{page:1,size:25,signature:''}};
function reportPageRows(report,rows){
 const state=reportPaging[report],data=report==='morning'?currentMorningReport:currentAfternoonReport,sort=reportTableUi[report];
 const signature=JSON.stringify([data.uploadedAt,currentUser,sort.sortKey,sort.sortDir,...['dss','dso','agent-type','search'].map(k=>document.getElementById(report+'-report-'+k)?.value||'')]);
 if(state.signature!==signature){state.page=1;state.signature=signature;}
 const pages=Math.max(1,Math.ceil(rows.length/state.size));state.page=Math.max(1,Math.min(pages,state.page));const start=(state.page-1)*state.size;
 let bar=document.getElementById(report+'-pagination');const table=document.getElementById(report+'-report-table');
 if(!bar&&table?.parentElement){bar=document.createElement('div');bar.id=report+'-pagination';bar.className='report-pagination';table.parentElement.insertAdjacentElement('afterend',bar);}
 if(bar)bar.innerHTML='<span>Showing '+(rows.length?start+1:0)+'–'+Math.min(start+state.size,rows.length)+' of '+rows.length+'</span><div><label>Rows <select aria-label="'+report+' report rows per page" onchange="setReportPageSize(\''+report+'\',this.value)">'+[25,50,100].map(n=>'<option '+(n===state.size?'selected':'')+'>'+n+'</option>').join('')+'</select></label><button type="button" '+(state.page===1?'disabled':'')+' onclick="changeReportPage(\''+report+'\',-1)">←</button><span>'+state.page+' / '+pages+'</span><button type="button" '+(state.page===pages?'disabled':'')+' onclick="changeReportPage(\''+report+'\',1)">→</button></div>';
 return rows.slice(start,start+state.size);
}
function changeReportPage(report,delta){if(!reportPaging[report])return;reportPaging[report].page+=delta;report==='morning'?renderMorningReport():renderAfternoonReport();}
function setReportPageSize(report,size){if(!reportPaging[report]||![25,50,100].includes(Number(size)))return;reportPaging[report].size=Number(size);reportPaging[report].page=1;report==='morning'?renderMorningReport():renderAfternoonReport();}
function reportHeaderHtml(report,cols){
    const state=reportTableUi[report]||{sortKey:'',sortDir:1};
    return '<tr>'+cols.map(c=>{const cls=c.key==='agent'?'agent-col':(c.key==='agentName'?'agent-name-col':(c.key==='dso'?'dso-col':c.number?'report-amount-col':c.key==='agentType'?'report-type-col':''));const wrap=report==='morning'&&['lastDayB2br','lastDayB2bs'].includes(c.key);const label=wrap?'<span class="report-wrap-label">LAST_DAY_<br>'+escapeMorningHtml(c.title.slice(9))+'</span>':'<span>'+escapeMorningHtml(c.title)+'</span>';const active=state.sortKey===c.key;const icon=active?(state.sortDir===1?'↑':'↓'):'⇅';const direction=active?(state.sortDir===1?'ascending':'descending'):'sortable';return '<th class="'+cls+(wrap?' b2b-wrap-head':'')+'"><div class="table-head-box"><button type="button" class="table-sort-btn" aria-label="Sort '+escapeMorningHtml(c.title)+' '+direction+'" title="Sort '+direction+'" onclick="setReportTableSort(\''+report+'\',\''+c.key+'\')">'+label+'<span class="table-sort-state'+(active?' active':'')+'" aria-hidden="true">'+icon+'</span></button></div></th>';}).join('')+'</tr>';
}
function reportCellHtml(col,row){
    const value=String(col.value(row)??''),cls=col.key==='agent'?'agent-col':(col.key==='agentName'?'agent-name-col':(col.key==='dso'?'dso-col':col.number?'report-amount-col':col.key==='agentType'?'report-type-col':''));
    if(col.key==='agentName'){const short=value.length>20?value.slice(0,17).trimEnd()+'...':value;return '<td class="'+cls+'" title="'+escapeMorningHtml(value)+'"><span class="agent-name-text">'+escapeMorningHtml(short)+'</span></td>'; }
    return '<td class="'+cls+'" title="'+escapeMorningHtml(value)+'">'+escapeMorningHtml(value)+'</td>';
}
function isZeroB2B(row,txn,sent,received){
    if(txn<0||sent<0||received<0)return false;
    return parseMorningNumber(row[txn])>0 && parseMorningNumber(row[sent])+parseMorningNumber(row[received])<5000;
}
function morningZeroB2B(row,map,period='last-day'){
    return period==='mtd'?isZeroB2B(row,map.mtdTxn,map.mtdB2bs,map.mtdB2br):isZeroB2B(row,map.lastDayTxn,map.lastDayB2bs,map.lastDayB2br);
}
function morningRatioInfo(row,map){
    const txn=map.mtdTxn>=0?parseMorningNumber(row[map.mtdTxn]):0;
    const cashIn=map.mtdCashIn>=0?parseMorningNumber(row[map.mtdCashIn]):0;
    const cashOut=map.mtdCashOut>=0?parseMorningNumber(row[map.mtdCashOut]):0;
    const inPercent=txn>0?(cashIn/txn)*100:0;
    const outPercent=txn>0?(cashOut/txn)*100:0;
    return {inPercent,outPercent,isCashOut:outPercent>inPercent};
}
function morningAgentType(row,map){
    const ratio=morningRatioInfo(row,map);
    const percent=n=>Number(n.toFixed(2)).toLocaleString('en-US',{maximumFractionDigits:2})+'%';
    return ratio.isCashOut?'Cash Out - '+percent(ratio.outPercent):'Cash In - '+percent(ratio.inPercent);
}
function populateMorningFilters(){
    const role=getRoleInfo(),dssSelect=document.getElementById('morning-report-dss');
    if(dssSelect){
        const dssWrap=dssSelect.closest('div');
        if(dssWrap)dssWrap.style.display=role.role==='DSO'?'none':'';
        const names=role.role==='DSS'?[String(role.dssName||'').trim().toUpperCase()]:(role.role==='DSO'?[]:[...dssDsoAssignmentIndex.keys()].sort());
        const current=String(dssSelect.value||'').trim().toUpperCase();
        dssSelect.innerHTML='<option value="">All DSS</option>'+names.map(n=>'<option value="'+escapeMorningHtml(n)+'">'+escapeMorningHtml(n)+'</option>').join('');
        if(role.role==='DSS'){dssSelect.value=names[0]||'';dssSelect.disabled=true;}else{dssSelect.disabled=false;if(names.includes(current))dssSelect.value=current;}
    }
    populateMorningDsoFilter();
}
function populateMorningDsoFilter(){
    const select=document.getElementById('morning-report-dso');if(!select)return;
    const headers=currentMorningReport.headers||[],rows=currentMorningReport.rows||[],map=morningColumnMap(headers),role=getRoleInfo();
    const current=normalizeScopeWallet(select.value||'');
    const selectedDss=String((document.getElementById('morning-report-dss')||{}).value||'').trim().toUpperCase();
    const allowed=selectedDss?getAssignedDsoWalletsForDss(selectedDss):null;
    const values=[...new Set(rows.map(r=>map.dso>=0?normalizeScopeWallet(r[map.dso]):'').filter(v=>v&&(!allowed||allowed.has(v))))].sort((a,b)=>Number(a)-Number(b));
    select.innerHTML='<option value="">All DSO</option>'+values.map(v=>'<option value="'+escapeMorningHtml(v)+'">'+escapeMorningHtml(v)+'</option>').join('');
    if(role.role==='DSO'){
        const own=normalizeScopeWallet(role.dsoWallet);select.innerHTML='<option value="'+escapeMorningHtml(own)+'">'+escapeMorningHtml(own)+'</option>';select.value=own;select.disabled=true;
    }else{select.disabled=false;if(values.includes(current))select.value=current;}
}
function morningDsoWallet(row,map){
    if(map.dso>=0)return normalizeScopeWallet(row[map.dso]);
    const agent=map.agent>=0?String(row[map.agent]??'').trim():'';
    if(!agent)return '';
    const master=(typeof authoritativeUddoktaDB!=='undefined'&&Array.isArray(authoritativeUddoktaDB))?authoritativeUddoktaDB:[];
    if(!morningDsoWallet.index || morningDsoWallet.source!==master){morningDsoWallet.index=new Map(master.map(item=>[String(item?.[1]??'').trim(),normalizeScopeWallet(item?.[0])]));morningDsoWallet.source=master;}
    return morningDsoWallet.index.get(agent)||'';
}
let morningPriorSnapshot;
function previousMorningAmounts(report, role){
    const asOf=report?.asOf;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(asOf||''))return null;
    const [year,month,day]=asOf.split('-').map(Number);
    const prior=new Date(Date.UTC(year,month-2,day));
    if(prior.getUTCDate()!==day)return null;
    const date=prior.toISOString().slice(0,10);
    const session=appSessionGeneration;
    if(morningPriorSnapshot?.date===date&&morningPriorSnapshot.session===session)return morningPriorSnapshot;
    const snapshot={date,session,amounts:null};
    morningPriorSnapshot=snapshot;
    (async()=>{
        try{
            const raw=role.role==='DSO'
                ?await securePrivateRead('morning_report_archive/'+date)
                :await firebaseRestReadFresh('morning_report_chunks/by_date/'+date);
            const data=raw?.asOf===date?await resolveChunkedReport('morning',raw):null;
            if(session!==appSessionGeneration||morningPriorSnapshot!==snapshot)return;
            if(data?.headers&&Array.isArray(data.rows)){
                const map=morningColumnMap(data.headers);
                if(map.agent>=0&&map.mtdTxn>=0){
                    snapshot.amounts=new Map();
                    for(const row of data.rows){
                        if(!canSeeMorningRow(row,data.headers,role,map))continue;
                        const key=reportAgentKey(row[map.agent]);
                        const value=String(row[map.mtdTxn]??'').trim();
                        if(key&&value)snapshot.amounts.set(key,parseMorningNumber(value));
                    }
                }
            }
        }catch(error){
            console.warn('Previous Morning archive unavailable:',error.message);
        }
        if(session===appSessionGeneration&&morningPriorSnapshot===snapshot)renderMorningReport();
    })();
    return snapshot;
}

function openFilteredWhatsApp(kind){
    const morning=kind==='morning', session=appSessionGeneration;
    const allowed=()=>currentUser && session===appSessionGeneration &&
        ['Admin','DM','DSO'].includes(getRoleInfo().role) &&
        document.getElementById('view-'+kind+'-report')?.classList.contains('active');
    if(!allowed())return;
    if(morning)renderMorningReport();else renderAfternoonReport();
    const report=morning?currentMorningReport:currentAfternoonReport;
    const rows=report.filteredRows||[], cols=report.reportCols||[];
    if(!rows.length||!cols.length)return alert('শেয়ার করার মতো উদ্যোক্তা নেই।');
    const type=document.getElementById(kind+'-report-agent-type').selectedOptions[0].textContent;
    const title=morning?'Morning':'Afternoon-Evening';
    const name=[title,report.reportDate||report.asOf||getDhakaToday(),type].join('_').replace(/[^a-z0-9_-]/gi,'_');
    const dialog=document.createElement('dialog');
    dialog.id='report-wa-dialog';
    dialog.style.cssText='margin:auto;padding:16px;width:min(94vw,760px);max-height:90dvh;overflow:auto;border:1px solid #94a3b8;border-radius:12px;background:#fff;color:#152e3b;font:14px system-ui';
    dialog.innerHTML=`<form method="dialog"><button aria-label="Close" style="float:right;font-size:21px;background:none;border:none;color:#334155;cursor:pointer">✕</button></form>
        <b>WhatsApp Share</b><p style="margin:6px 0"></p>
        <div style="overflow:auto;max-height:44vh;border:1px solid #ddd"><canvas style="display:block;max-width:100%"></canvas></div>
        <div style="display:flex;align-items:center;justify-content:center;gap:12px;margin:8px 0"><button class="btn btn-sec" data-prev>‹</button><span></span><button class="btn btn-sec" data-next>›</button></div>
        <div style="display:flex;flex-wrap:wrap;gap:7px"><button class="btn" style="background:#087d50;color:white" data-png>Share PNG</button><button class="btn btn-sec" data-excel>Excel · All pages</button><a href="https://web.whatsapp.com/" target="_blank" rel="noopener noreferrer" style="color:#087d50;align-self:center">WhatsApp Web ↗</a></div>
        <div role="status" style="margin-top:8px;font-size:13px"></div>`;
    const el=s=>dialog.querySelector(s),canvas=el('canvas'),ctx=canvas.getContext('2d');
    const png=el('[data-png]'),excel=el('[data-excel]'),note=el('[role=status]');
    el('p').textContent=title+' · '+type+' · '+rows.length+' উদ্যোক্তা';
    let page=0,imageFile,bookFile,revision=0;
    const size=40,pages=Math.ceil(rows.length/size);
    const live=()=>dialog.open&&allowed();
    const values=row=>cols.map(c=>String(c.value(row)??''));
    const native=file=>!!(navigator.share&&navigator.canShare?.({files:[file]}));
    async function send(file){
        if(!file||!live())return;
        if(native(file)){
            try{await navigator.share({files:[file]});return;}
            catch(e){if(e.name==='AbortError'||!live())return;}
        }
        const link=document.createElement('a');link.href=URL.createObjectURL(file);link.download=file.name;link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),60000);
        note.textContent='ডাউনলোড করা ফাইলটি WhatsApp-এ 📎 দিয়ে যুক্ত করুন।';
    }
    function draw(){
        const id=++revision,start=page*size,part=rows.slice(start,start+size).map(values);
        const grid=[cols.map(c=>c.title),...part];
        el('[data-prev]').disabled=!page;el('[data-next]').disabled=page===pages-1;
        el('span').textContent=(start+1)+'–'+(start+part.length)+' / '+rows.length;
        png.disabled=true;imageFile=null;
        const font='17px Arial, sans-serif';ctx.font='bold '+font;
        const widths=cols.map((c,i)=>Math.min(c.key==='agentName'?360:270,Math.max(...grid.map(r=>Math.ceil(ctx.measureText(r[i]).width)+18))));
        canvas.width=1+widths.reduce((x,y)=>x+y,0);canvas.height=grid.length*32+1;
        ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.fillStyle='#e2f2eb';ctx.fillRect(0,0,canvas.width,32);
        ctx.strokeStyle='#667580';ctx.fillStyle='#142532';ctx.textBaseline='middle';
        grid.forEach((r,j)=>{let x=0;ctx.font=j?font:'bold '+font;
            r.forEach((v,i)=>{const w=widths[i],right=j&&cols[i].number;
                ctx.strokeRect(x+.5,j*32+.5,w,32);ctx.textAlign=right?'right':'left';
                ctx.fillText(v,right?x+w-7:x+7,j*32+16,w-14);x+=w;});});
        canvas.toBlob(blob=>{
            if(!live()||revision!==id)return;
            if(!blob){note.textContent='PNG তৈরি হয়নি। Excel ব্যবহার করুন।';return;}
            imageFile=new File([blob],name+'_'+(page+1)+'-of-'+pages+'.png',{type:'image/png'});
            png.textContent=(native(imageFile)?'Share':'Download')+' PNG ('+(page+1)+'/'+pages+')';
            note.textContent=native(imageFile)?'শেয়ার মেনু থেকে WhatsApp ও প্রাপক বেছে নিন।':'ফাইল ডাউনলোড করে WhatsApp-এ যুক্ত করুন।';
            png.disabled=false;
        },'image/png');
    }
    el('[data-prev]').onclick=()=>{if(live()&&page>0){page--;draw();}};
    el('[data-next]').onclick=()=>{if(live()&&page+1<pages){page++;draw();}};
    png.onclick=()=>send(imageFile);
    excel.onclick=async()=>{
        if(!live())return;
        if(bookFile)return send(bookFile);
        excel.disabled=true;
        try{
            await ensureXlsxSdk();if(!live())return;
            const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet([cols.map(c=>c.title),...rows.map(values)]);
            ws['!cols']=cols.map(c=>({wch:c.key==='agentName'?32:Math.max(17,c.title.length+2)}));
            XLSX.utils.book_append_sheet(wb,ws,'Report');
            bookFile=new File([XLSX.write(wb,{type:'array',bookType:'xlsx'})],name+'.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
            if(native(bookFile)&&!navigator.userActivation?.isActive){excel.textContent='Share Excel';note.textContent='Excel প্রস্তুত। Share Excel চাপুন।';return;}
            await send(bookFile);
        }catch{note.textContent='Excel তৈরি হয়নি। আবার চেষ্টা করুন।';}finally{excel.disabled=false;}
    };
    document.body.append(dialog);dialog.showModal();
    const timer=setInterval(()=>{if(!allowed())dialog.close();},500);
    dialog.onclose=()=>{clearInterval(timer);dialog.remove();};
    draw();
}
function renderMorningReport(){
    if(!document.getElementById('view-morning-report')?.classList.contains('active'))return;
    updateReportUploadMeta('morning',currentMorningReport);
    const headers=currentMorningReport.headers||[], rows=currentMorningReport.rows||[];
    const map=morningColumnMap(headers),ratioCache=new WeakMap();
    const ratioFor=r=>{if(!ratioCache.has(r))ratioCache.set(r,morningRatioInfo(r,map));return ratioCache.get(r);};
    const dssValue=String((document.getElementById('morning-report-dss')||{}).value||'').trim().toUpperCase();
    const dsoValue=normalizeScopeWallet((document.getElementById('morning-report-dso')||{}).value||'');
    const typeValue=String((document.getElementById('morning-report-agent-type')||{}).value||'all');
    const q=String((document.getElementById('morning-report-search')||{}).value||'').trim().toLowerCase();
    const role=getRoleInfo();
    let filtered=rows.filter(r=>canSeeMorningRow(r,headers,role,map));
    if(dssValue&&map.dso>=0){const allowed=getAssignedDsoWalletsForDss(dssValue);filtered=filtered.filter(r=>allowed.has(normalizeScopeWallet(r[map.dso])));}
    if(dsoValue&&map.dso>=0)filtered=filtered.filter(r=>normalizeScopeWallet(r[map.dso])===dsoValue);
    if(q)filtered=filtered.filter(r=>[map.agent>=0?r[map.agent]:'',map.agentName>=0?r[map.agentName]:''].some(v=>String(v).toLowerCase().includes(q)));
    const zeroCardRows=filtered.filter(r=>morningRowIsActive(r,map));
    if(typeValue==='cash-in')filtered=filtered.filter(r=>!ratioFor(r).isCashOut);
    if(typeValue==='cash-out')filtered=filtered.filter(r=>ratioFor(r).isCashOut);
    const zeroPeriod=typeValue==='zero-b2b-mtd'?'mtd':'last-day';
    const isMorningZero=r=>morningZeroB2B(r,map,zeroPeriod);
    if(typeValue==='zero-b2b'||typeValue==='zero-b2b-mtd')filtered=filtered.filter(isMorningZero);
    if(q)filtered=filtered.filter(r=>[map.agent>=0?r[map.agent]:'',map.agentName>=0?r[map.agentName]:''].some(v=>String(v).toLowerCase().includes(q)));
    // Cash Out dominant agents stay at the top; within that group, higher ratio comes first.
    filtered.sort((a,b)=>{
        const ar=ratioFor(a),br=ratioFor(b);
        if(ar.isCashOut!==br.isCashOut)return ar.isCashOut?-1:1;
        return ar.isCashOut?(br.outPercent-ar.outPercent):(br.inPercent-ar.inPercent);
    });
    // Activity restricts the table/counts only. Amounts keep every account
    // within the existing role, DSO, search and Uddokta-type selection.
    const amountRows=filtered;
    filtered=filtered.filter(r=>morningRowIsActive(r,map));
    let mtd=0,lastDay=0,totalCashIn=0,totalCashOut=0,balance=0;
    const agents=new Set(filtered.map(r=>map.agent>=0?String(r[map.agent]??'').trim():'').filter(Boolean));
    amountRows.forEach(r=>{
        if(map.mtdTxn>=0)mtd+=parseMorningNumber(r[map.mtdTxn]);
        if(map.lastDayTxn>=0)lastDay+=parseMorningNumber(r[map.lastDayTxn]);
        if(map.mtdCashIn>=0)totalCashIn+=parseMorningNumber(r[map.mtdCashIn]);
        if(map.mtdCashOut>=0)totalCashOut+=parseMorningNumber(r[map.mtdCashOut]);
        if(map.balance>=0&&ratioFor(r).isCashOut)balance+=parseMorningNumber(r[map.balance]);
    });
    const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v;};
    const totalCashOutPercent=mtd>0?(totalCashOut/mtd)*100:0;
    const totalCashInPercent=mtd>0?(totalCashIn/mtd)*100:0;
    const formatPercent=n=>Number(n.toFixed(2)).toLocaleString('en-US',{maximumFractionDigits:2})+'%';
    set('morning-kpi-agent-count',map.status>=0?formatMorningNumber(agents.size):'—');
    const activeNotice=document.getElementById('morning-active-notice');
    if(activeNotice){activeNotice.hidden=!rows.length||map.status>=0;activeNotice.textContent=map.status<0?'Active উদ্যোক্তা চেনার Status কলাম পাওয়া যায়নি। Uddokta Account Status / Account Status কলামসহ Morning Report Upload করুন। Amount-গুলো সব উদ্যোক্তা থেকে হিসাব করা হয়েছে।':'';}
    const zeroCount=period=>new Set(zeroCardRows.filter(r=>morningZeroB2B(r,map,period)).map((r,i)=>map.agent>=0?reportAgentKey(r[map.agent])||('__row_'+i):('__row_'+i))).size;
    set('morning-kpi-zero-last-day',map.status>=0&&map.lastDayB2bs>=0&&map.lastDayB2br>=0?formatMorningNumber(zeroCount('last-day')):'—');
    set('morning-kpi-zero-mtd',map.status>=0&&map.mtdB2bs>=0&&map.mtdB2br>=0?formatMorningNumber(zeroCount('mtd')):'—');
    const missingB2B=[['LAST_DAY_B2BS',map.lastDayB2bs],['LAST_DAY_B2BR',map.lastDayB2br],['MTD_B2BS',map.mtdB2bs],['MTD_B2BR',map.mtdB2br]].filter(x=>x[1]<0).map(x=>x[0]);
    const zeroNotice=document.getElementById('morning-zero-notice');if(zeroNotice){zeroNotice.hidden=!rows.length||!missingB2B.length;zeroNotice.textContent=missingB2B.length?'ZERO B2B হিসাবের কলাম নেই: '+missingB2B.join(', ')+'. Morning Excel আবার Upload করুন।':'';}
    set('morning-kpi-mtd',formatMorningNumber(mtd));
    set('morning-kpi-last-day-card',formatMorningNumber(lastDay));
    set('morning-kpi-cash-out-percent',formatPercent(totalCashOutPercent));
    set('morning-kpi-cash-in-percent',formatPercent(totalCashInPercent));
    set('morning-kpi-balance',formatMorningNumber(balance));
    const head=document.getElementById('morning-report-head'),body=document.getElementById('morning-report-body');
    const showWallet=role.role==='Admin'||role.role==='DM';
    const previous=map.lastMonthTxn<0?previousMorningAmounts(fullMorningReport,role):null;
    const reportCols=[
        ...(showWallet?[{title:'DSO Wallet',key:'dso',value:r=>morningDsoWallet(r,map)}]:[]),
        {title:'AGENT',key:'agent',value:r=>map.agent>=0?(r[map.agent]??''):''},
        {title:'AGENTNAME',key:'agentName',value:r=>map.agentName>=0?(r[map.agentName]??''):''},
        {title:'AGENT TYPE',key:'agentType',value:r=>morningAgentType(r,map)},
        {title:'BALANCE',key:'balance',number:true,value:r=>map.balance>=0?formatMorningNumber(parseMorningNumber(r[map.balance])):''},
        {title:'LAST_DAY_B2BR',key:'lastDayB2br',number:true,value:r=>map.lastDayB2br>=0?formatMorningNumber(parseMorningNumber(r[map.lastDayB2br])):'—'},
        {title:'LAST_DAY_B2BS',key:'lastDayB2bs',number:true,value:r=>map.lastDayB2bs>=0?formatMorningNumber(parseMorningNumber(r[map.lastDayB2bs])):'—'},
        {title:'MTD_TXN',key:'mtdTxn',number:true,value:r=>map.mtdTxn>=0?formatMorningNumber(parseMorningNumber(r[map.mtdTxn])):''},
        {title:map.lastMonthTxn>=0?'LAST_MONTH_TXN':'LAST_MONTH_MTD_TXN',key:'lastMonthTxn',number:true,value:r=>{
            const value=map.lastMonthTxn>=0?String(r[map.lastMonthTxn]??'').trim():previous?.amounts?.get(reportAgentKey(r[map.agent]));
            return value===undefined||value===''?'—':formatMorningNumber(parseMorningNumber(value));
        }},
        {title:'MTD ISLAMIC CICO',key:'islamicCico',number:true,value:r=>map.islamicCico>=0?formatMorningNumber(parseMorningNumber(r[map.islamicCico])):''},
        {title:'LAST_DAY_TXN',key:'lastDayTxn',number:true,value:r=>map.lastDayTxn>=0?formatMorningNumber(parseMorningNumber(r[map.lastDayTxn])):''},
        {title:'LAST_DAY_CASH_IN',key:'lastDayCashIn',number:true,value:r=>map.lastDayCashIn>=0?formatMorningNumber(parseMorningNumber(r[map.lastDayCashIn])):''},
        {title:'LAST_DAY_CASH_OUT',key:'lastDayCashOut',number:true,value:r=>map.lastDayCashOut>=0?formatMorningNumber(parseMorningNumber(r[map.lastDayCashOut])):''}
    ];
    filtered=applyReportTableUi('morning',filtered,reportCols,isMorningZero,r=>parseMorningNumber(r[zeroPeriod==='mtd'?map.mtdTxn:map.lastDayTxn]));
    const table=document.getElementById('morning-report-table');if(table){table.style.setProperty('--agent-left',showWallet?'var(--dso-width)':'0px');table.style.setProperty('--name-left',showWallet?'calc(var(--dso-width) + var(--agent-width))':'var(--agent-width)');}
    if(head)head.innerHTML=reportHeaderHtml('morning',reportCols);
    const visibleRows=reportPageRows('morning',filtered);
    if(body)body.innerHTML=filtered.length?visibleRows.map(r=>'<tr class="'+(isMorningZero(r)?'zero-b2b-row':'')+'">'+reportCols.map(c=>reportCellHtml(c,r)).join('')+'</tr>').join(''):'<tr><td colspan="'+reportCols.length+'">'+(map.status>=0?'No matching active Uddokta found.':'Active status column is missing from this report.')+'</td></tr>';
    const wa=document.getElementById('wa-morning');wa.hidden=!['Admin','DM','DSO'].includes(role.role);wa.disabled=!filtered.length;
    const dl=document.getElementById('btn-download-morning');if(dl)dl.disabled=!filtered.length;
    currentMorningReport.filteredRows=filtered;currentMorningReport.reportCols=reportCols;
}
async function downloadMorningReport(){
    const rows=currentMorningReport.filteredRows||[];if(!rows.length){alert('No Morning Report data is available to download.');return;}
    try{await ensureXlsxSdk();}catch(e){alert('Excel download library could not load. Check your internet connection.');return;}
    const cols=currentMorningReport.reportCols||[];const outputHeaders=cols.map(c=>c.title);const outputRows=rows.map(r=>cols.map(c=>c.value(r)));
    const aoa=[outputHeaders,...outputRows];const ws=XLSX.utils.aoa_to_sheet(aoa);ws['!cols']=outputHeaders.map((h,i)=>({wch:Math.min(40,Math.max(String(h).length+2,...outputRows.slice(0,100).map(r=>String(r[i]??'').length+2)))}));
    const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Morning Report');XLSX.writeFile(wb,'Morning_Report.xlsx');
}

// Afternoon / Evening report uses a separate cache and Firebase node so Morning data is never overwritten.
let pendingAssignmentRows=null;
function clearAssignmentUpload(){pendingAssignmentRows=null;const i=document.getElementById('assignment-excel-file');if(i)i.value='';const b=document.getElementById('btn-save-assignment');if(b)b.disabled=true;setMorningStatus('assignment-upload-status','Select an Excel file. Required headers: DSS, DSO.');}
async function previewAssignmentExcel(input){
    pendingAssignmentRows=null;const btn=document.getElementById('btn-save-assignment');if(btn)btn.disabled=true;const file=input&&input.files&&input.files[0];if(!file){clearAssignmentUpload();return;}
    setMorningStatus('assignment-upload-status','Reading assignment Excel...');try{await ensureXlsxSdk();}catch(e){setMorningStatus('assignment-upload-status','Excel reader could not load.','error');return;}
    const reader=new FileReader();reader.onload=e=>{try{const wb=XLSX.read(e.target.result,{type:'array',dense:true}),sheet=wb.Sheets[wb.SheetNames[0]],matrix=XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',raw:false,blankrows:false});if(matrix.length<2)throw new Error('No data rows found.');const headers=matrix[0].map(String),dssI=afternoonHeaderIndex(headers,['DSS','DSS Name']),dsoI=afternoonHeaderIndex(headers,['DSO','DSO Number','DSO Wallet']);if(dssI<0||dsoI<0)throw new Error(wb.SheetNames.some(n=>/^uddokta$/i.test(n.trim()))?'This is a monthly performance file. Open Reports > Month wise performance report. DSS will come from updated Uddokta Information.':'Required headers: DSS, DSO');const seen=new Set(),rows=[];matrix.slice(1).forEach(r=>{const dss=String(r[dssI]||'').trim().toUpperCase(),dso=normalizeScopeWallet(r[dsoI]);const key=dss+'|'+dso;if(dss&&dso&&!seen.has(key)){seen.add(key);rows.push({dss,dso});}});if(!rows.length)throw new Error('No valid DSS–DSO assignment found.');pendingAssignmentRows=rows;if(btn)btn.disabled=false;setMorningStatus('assignment-upload-status',`Ready: ${rows.length} unique DSS–DSO assignments.`,'ok');}catch(err){setMorningStatus('assignment-upload-status','Could not read Excel: '+err.message,'error');}};reader.readAsArrayBuffer(file);
}
// Add one assignment atomically; never replace or silently transfer an existing DSO.
async function addDso847Assignment(){
    const status='assignment-upload-status',button=document.getElementById('btn-add-dso-847');
    if(currentUser!=='admin'||getRoleInfo().role!=='Admin'||firebase.auth().currentUser?.uid!=='dms_admin'||!db){setMorningStatus(status,'Admin login required.','error');return;}
    const session=appSessionGeneration;let conflict=false;
    if(button)button.disabled=true;
    try{
        const result=await db.ref('dss_dso_assignments_common').transaction(data=>{
            if(currentUser!=='admin'||session!==appSessionGeneration||mustChangeDefaultPassword)return;
            const rows=Object.entries(data||{}),matches=rows.filter(([,r])=>normalizeScopeWallet(r?.dso)==='847');
            conflict=matches.length>1||matches.some(([,r])=>resolveDssName(r?.dss)!==resolveDssName('MD. ALAMIN')||(r?.dsoName&&r.dsoName!=='S.M. RAKIB AL HASAN'));
            if(conflict)return;
            if(matches.length){const [key,row]=matches[0];if(row.dsoName)return;return {...data,[key]:{...row,dsoName:'S.M. RAKIB AL HASAN'}};}
            if(Object.hasOwn(data||{},'dso_847')){conflict=true;return;}
            return {...(data||{}),dso_847:{dso:'847',dss:'MD. ALAMIN',dsoName:'S.M. RAKIB AL HASAN'}};
        });
        if(currentUser!=='admin'||session!==appSessionGeneration)return;
        if(conflict)throw Error('DSO 847 already has a different assignment. Review existing mapping first.');
        const saved=result.snapshot.val();
        if(!Object.values(saved||{}).some(r=>normalizeScopeWallet(r?.dso)==='847'&&resolveDssName(r?.dss)===resolveDssName('MD. ALAMIN')&&r.dsoName==='S.M. RAKIB AL HASAN'))throw Error('Assignment was not saved.');
        applyCommonDssDsoAssignments(saved);
        if(result.committed)void firebaseRestWrite('dms_live_update_signal',JSON.stringify({type:'assignment',revision:Date.now()}),'PUT',null,8000).catch(()=>{});
        setMorningStatus(status,'DSO 847 — S.M. RAKIB AL HASAN — assigned to Alamin. Existing assignments preserved.','ok');
    }catch(e){if(currentUser==='admin'&&session===appSessionGeneration)setMorningStatus(status,e.message,'error');}
    finally{if(button)button.disabled=false;}
}
async function saveAssignmentExcel(){
    if(getRoleInfo().role!=='Admin'){alert('Only Admin can upload assignments.');return;}if(!pendingAssignmentRows){alert('Select a valid assignment Excel first.');return;}if(!db){setMorningStatus('assignment-upload-status','Database is not connected.','error');return;}
    const payload={};pendingAssignmentRows.forEach((x,i)=>payload['assignment_'+i]={dss:x.dss,dso:x.dso});
    beginUploadProgress('DSS–DSO Assignment Upload');
    try{await db.ref('dss_dso_assignments_common').set(payload);await db.ref('dms_live_update_signal').set({type:'assignment',revision:Date.now()});applyCommonDssDsoAssignments(pendingAssignmentRows);setMorningStatus('assignment-upload-status',`${pendingAssignmentRows.length} assignments uploaded. All reports now use this mapping.`,'ok');completeUploadProgress('DSS–DSO Assignment uploaded successfully');}catch(e){failUploadProgress('Assignment upload failed');setMorningStatus('assignment-upload-status','Upload failed: '+e.message,'error');}
}
let pendingAfternoonExcel=null;
let currentAfternoonReport={headers:[],rows:[]};
function reportAgentKey(value){
    const number=normalizeUddoktaNumber(value);
    return number||String(value??'').trim().toUpperCase();
}
function visibleMorningAgentKeys(data){
    const source=data&&Array.isArray(data.headers)&&Array.isArray(data.rows)?data:null;
    if(!source)return new Set();
    const map=morningColumnMap(source.headers);
    if(map.agent<0)return new Set();
    const keys=new Set();
    source.rows.forEach(row=>{
        if(!Array.isArray(row)||!morningRowIsActive(row,map)||!canSeeMorningRow(row,source.headers))return;
        const key=reportAgentKey(row[map.agent]);if(key)keys.add(key);
    });
    return keys;
}
function filterAfternoonRowsByMorning(rows,headers,morningKeys){
    const map=afternoonColumnMap(headers);
    if(map.agent<0||!(morningKeys instanceof Set))return [];
    return rows.filter(row=>morningKeys.has(reportAgentKey(row[map.agent])));
}
function morningAgentTypeIndex(){
    const result=new Map(),headers=currentMorningReport.headers||[],map=morningColumnMap(headers);
    if(map.agent<0)return result;
    (currentMorningReport.rows||[]).forEach(row=>{
        const key=reportAgentKey(row[map.agent]);
        if(!key)return;
        const ratio=morningRatioInfo(row,map);
        result.set(key,{key:ratio.isCashOut?'cash-out':'cash-in',label:morningAgentType(row,map)});
    });
    return result;
}
function afternoonZeroB2BAgentKeys(){
    const keys=new Set(),headers=currentAfternoonReport.headers||[],map=afternoonColumnMap(headers);
    if(map.agent<0)return keys;
    (currentAfternoonReport.rows||[]).forEach(row=>{
        const total=map.totalTxn>=0?parseMorningNumber(row[map.totalTxn]):0;
        const sent=map.b2bs>=0?parseMorningNumber(row[map.b2bs]):0;
        const received=map.b2br>=0?parseMorningNumber(row[map.b2br]):0;
        if(isZeroB2B(row,map.totalTxn,map.b2bs,map.b2br)){const key=reportAgentKey(row[map.agent]);if(key)keys.add(key);}
    });
    return keys;
}
function normalAfternoonHeader(value){return String(value||'').trim().toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]/g,'');}
function afternoonHeaderIndex(headers,aliases){
    const normalized=headers.map(normalAfternoonHeader);
    for(const alias of aliases){const i=normalized.indexOf(normalAfternoonHeader(alias));if(i>=0)return i;}
    return -1;
}
const afternoonColumnMaps=new WeakMap();
function afternoonColumnMap(headers){if(afternoonColumnMaps.has(headers))return afternoonColumnMaps.get(headers);const result={
    dso:afternoonHeaderIndex(headers,['DSO','DSO Number','DSO Wallet','DSO ID']),
    agent:afternoonHeaderIndex(headers,['AGENT','Agent Number','Uddokta Number']),
    agentName:afternoonHeaderIndex(headers,['AGENTNAME','Agent Name','Uddokta Name']),
    balance:afternoonHeaderIndex(headers,['BALANCE','BALAN,CE','E-Money Balance']),
    cashIn:afternoonHeaderIndex(headers,['CASH_IN','Cash In','CashIn']),
    cashOut:afternoonHeaderIndex(headers,['CASH_OUT','Cash Out','CashOut']),
    totalTxn:afternoonHeaderIndex(headers,['TOTAL_TXN','Total Txn','Total Transaction']),
    b2bs:afternoonHeaderIndex(headers,['B2BS_AMT','B2BS Amount','B2BS']),
    b2br:afternoonHeaderIndex(headers,['B2BR_AMT','B2BR Amount','B2BR'])
};afternoonColumnMaps.set(headers,result);return result;}
function clearAfternoonUpload(){
    pendingAfternoonExcel=null;
    const input=document.getElementById('afternoon-excel-file');if(input)input.value='';
    const btn=document.getElementById('btn-save-afternoon-excel');if(btn)btn.disabled=true;
    setMorningStatus('afternoon-upload-preview','Select an Excel file to preview.');
}
async function previewAfternoonExcel(input){
    pendingAfternoonExcel=null;
    const btn=document.getElementById('btn-save-afternoon-excel');if(btn)btn.disabled=true;
    const file=input&&input.files&&input.files[0];if(!file){clearAfternoonUpload();return;}
    setMorningStatus('afternoon-upload-preview','Loading Excel reader...');
    try{await ensureXlsxSdk();}catch(e){setMorningStatus('afternoon-upload-preview','Excel reader could not load. Check your internet connection.','error');return;}
    setMorningStatus('afternoon-upload-preview','Reading Excel file...');
    const reader=new FileReader();
    reader.onload=function(e){try{
        const wb=XLSX.read(e.target.result,{type:'array',cellDates:false,dense:true});
        const sheetName=wb.SheetNames[0];if(!sheetName)throw new Error('No worksheet found.');
        const matrix=XLSX.utils.sheet_to_json(wb.Sheets[sheetName],{header:1,defval:'',raw:false,blankrows:false});
        if(matrix.length<2)throw new Error('The worksheet has no data rows.');
        const sourceWidth=matrix.reduce((width,row)=>Math.max(width,row.length),0);
            const headers=Array.from({length:sourceWidth},(_,i)=>String(matrix[0][i]??'').trim()||('Column '+(i+1)));
        const rows=matrix.slice(1).map(r=>headers.map((_,i)=>String((r||[])[i]??''))).filter(r=>r.some(Boolean));
        const map=afternoonColumnMap(headers);
        const required=['dso','agent','agentName','balance','cashIn','cashOut','totalTxn','b2bs','b2br'];
        const labels={dso:'DSO',agent:'AGENT',agentName:'AGENTNAME',balance:'BALANCE',cashIn:'CASH_IN',cashOut:'CASH_OUT',totalTxn:'TOTAL_TXN',b2bs:'B2BS_AMT',b2br:'B2BR_AMT'};
        const missing=required.filter(k=>map[k]<0).map(k=>labels[k]);if(missing.length)throw new Error('Required column missing: '+missing.join(', '));
        pendingAfternoonExcel={headers,rows,fileName:file.name,sheetName};
        setMorningStatus('afternoon-upload-preview',`Ready: ${file.name} • ${rows.length} rows • all ${headers.length} columns preserved`,'ok');
        if(btn)btn.disabled=false;
    }catch(err){setMorningStatus('afternoon-upload-preview','Could not read Excel: '+err.message,'error');}};
    reader.onerror=()=>setMorningStatus('afternoon-upload-preview','Could not read the selected file.','error');
    reader.readAsArrayBuffer(file);
}
async function saveAfternoonExcel(){
    if(getRoleInfo().role!=='Admin'){alert('Only Admin can upload the Afternoon/Evening Excel file.');return;}
    if(!pendingAfternoonExcel){alert('Please select a valid Excel file first.');return;}
    if(!db||!window.firebase||!firebase.database){setMorningStatus('afternoon-upload-preview','Database is not connected. Check internet connection and try again.','error');return;}
    const btn=document.getElementById('btn-save-afternoon-excel');if(btn)btn.disabled=true;
    setMorningStatus('afternoon-upload-preview','Uploading Afternoon/Evening data...');
    beginUploadProgress('Afternoon/Evening Report Upload');
    const payload={headers:pendingAfternoonExcel.headers,rows:pendingAfternoonExcel.rows,fileName:pendingAfternoonExcel.fileName,sheetName:pendingAfternoonExcel.sheetName,uploadedBy:String(currentUser||''),uploadedAt:firebase.database.ServerValue.TIMESTAMP,rowCount:pendingAfternoonExcel.rows.length,schemaVersion:1};
    
    try{
        const saved=await saveReportInParallelChunks('afternoon',payload);try{privateDataStorage.setItem('afternoon_report_current',JSON.stringify(saved));}catch(_){}applyAfternoonReportData(saved,'saved cloud');
        setMorningStatus('afternoon-upload-preview',`Upload successful. ${payload.rows.length} rows saved. Previous file was replaced.`,'ok');
        completeUploadProgress('Afternoon/Evening Report uploaded successfully');
    }catch(err){failUploadProgress('Afternoon/Evening upload failed');setMorningStatus('afternoon-upload-preview','Upload failed: '+err.message,'error');}
    finally{if(btn)btn.disabled=false;}
}
function canSeeAfternoonRow(row,headers,role=getRoleInfo(),map=afternoonColumnMap(headers)){
    if(role.role==='Admin'||role.role==='DM')return true;
    if(role.role==='DSO')return map.dso>=0&&normalizeScopeWallet(row[map.dso])===normalizeScopeWallet(role.dsoWallet);
    return false;
}
function applyAfternoonReportData(data,source){
    if(!currentUser)return false;
    if(!data||!Array.isArray(data.headers)||!Array.isArray(data.rows))return false;
    if(isOlderUploadedReport(data,fullAfternoonReport))return false;
    fullAfternoonReport=data;
    scheduleReportCache('afternoon',data);
    // Rows come only from Afternoon/Evening upload; AGENT TYPE is joined live from Morning by AGENT number.
    const role=getRoleInfo(),map=afternoonColumnMap(data.headers);
    const scoped=data.rows.filter(row=>Array.isArray(row)&&canSeeAfternoonRow(row,data.headers,role,map));
    currentAfternoonReport={headers:data.headers,rows:scoped,fileName:data.fileName||'',uploadedAt:data.uploadedAt||0};
    populateAfternoonFilters();renderAfternoonReport();
    if(currentMorningReport&&Array.isArray(currentMorningReport.rows)&&currentMorningReport.rows.length)renderMorningReport();
    setMorningStatus('afternoon-report-status',`${scoped.length} rows updated in real time${data.fileName?' • '+data.fileName:''}${source?' • '+source:''}. Uddokta Type: Morning Report.`,'ok');return true;
}
function startAfternoonReportRealtime(){
    if(!db)return false;
    if(afternoonReportRealtimeRef)return true;
    const ref=db.ref('afternoon_report_current');afternoonReportRealtimeRef=ref;
    ref.on('value',snap=>{
        const raw=snap.val(),token=++afternoonRealtimeToken,user=currentUser,generation=appSessionGeneration;
        const valid=()=>user===currentUser&&generation===appSessionGeneration&&token===afternoonRealtimeToken;
        resolveChunkedReport('afternoon',raw).then(data=>{
            if(!valid())return;
            if(data&&Array.isArray(data.headers)&&Array.isArray(data.rows)){
                applyAfternoonReportData(data,'live cloud');
            }else{
                fullAfternoonReport=null;currentAfternoonReport={headers:[],rows:[]};try{privateDataStorage.removeItem('afternoon_report_current');}catch(_){}populateAfternoonFilters();renderAfternoonReport();
                setMorningStatus('afternoon-report-status','No Afternoon/Evening Excel file was found.','error');
            }
        }).catch(e=>{if(valid())setMorningStatus('afternoon-report-status','Afternoon/Evening data load failed: '+e.message,'error');});
    },e=>{ref.off();if(afternoonReportRealtimeRef===ref)afternoonReportRealtimeRef=null;setMorningStatus('afternoon-report-status','Live Afternoon/Evening connection failed: '+e.message,'error');});
    return true;
}
async function loadAfternoonReport(){
    const applyData=applyAfternoonReportData;
    let cached=null;if(!fullAfternoonReport)try{cached=JSON.parse(privateDataStorage.getItem('afternoon_report_current')||'null');}catch(e){}
    const cacheShown=applyData(fullAfternoonReport||cached,fullAfternoonReport?'live memory':'cached');if(!cacheShown)setMorningStatus('afternoon-report-status','Loading latest Afternoon/Evening upload...');
    if(!db){if(!cacheShown){currentAfternoonReport={headers:[],rows:[]};renderAfternoonReport();setMorningStatus('afternoon-report-status','No Afternoon/Evening Excel file was found.','error');}return;}
    // Start both listeners: Afternoon rows update live and Morning changes update their AGENT TYPE live.
    startMorningReportRealtime();
    startAfternoonReportRealtime();
    db?.refreshScopedReads?.('morning');db?.refreshScopedReads?.('afternoon');
}
function populateAfternoonFilters(){
    const role=getRoleInfo(),dssSelect=document.getElementById('afternoon-report-dss'),card=document.getElementById('afternoon-filter-card');
    // Every role keeps the filter card. Permission-scoped DSS/DSO selectors may be locked,
    // but Uddokta type and search remain usable for everyone.
    if(card)card.classList.remove('hidden');
    if(dssSelect){const dssWrap=dssSelect.closest('div');if(dssWrap)dssWrap.style.display=role.role==='DSO'?'none':'';const names=role.role==='DSS'?[String(role.dssName||'').trim().toUpperCase()]:(role.role==='DSO'?[]:[...dssDsoAssignmentIndex.keys()].sort());const current=String(dssSelect.value||'').trim().toUpperCase();dssSelect.innerHTML='<option value="">All DSS</option>'+names.map(n=>'<option value="'+escapeMorningHtml(n)+'">'+escapeMorningHtml(n)+'</option>').join('');if(role.role==='DSS'){dssSelect.value=names[0]||'';dssSelect.disabled=true;}else{dssSelect.disabled=false;if(names.includes(current))dssSelect.value=current;}}
    populateAfternoonDsoFilter();
}
function populateAfternoonDsoFilter(){
    const select=document.getElementById('afternoon-report-dso');if(!select)return;
    const map=afternoonColumnMap(currentAfternoonReport.headers||[]),role=getRoleInfo(),current=normalizeScopeWallet(select.value||'');
    const selectedDss=String((document.getElementById('afternoon-report-dss')||{}).value||'').trim().toUpperCase();
    const allowed=selectedDss?getAssignedDsoWalletsForDss(selectedDss):null;
    const values=[...new Set((currentAfternoonReport.rows||[]).map(r=>map.dso>=0?normalizeScopeWallet(r[map.dso]):'').filter(v=>v&&(!allowed||allowed.has(v))))].sort((a,b)=>Number(a)-Number(b));
    select.innerHTML='<option value="">All DSO</option>'+values.map(v=>'<option value="'+escapeMorningHtml(v)+'">'+escapeMorningHtml(v)+'</option>').join('');
    if(role.role==='DSO'){const own=normalizeScopeWallet(role.dsoWallet);select.innerHTML='<option value="'+escapeMorningHtml(own)+'">'+escapeMorningHtml(own)+'</option>';select.value=own;select.disabled=true;}else{select.disabled=false;if(values.includes(current))select.value=current;}
}
function renderAfternoonReport(){
    if(!document.getElementById('view-afternoon-report')?.classList.contains('active'))return;
    updateReportUploadMeta('afternoon',currentAfternoonReport);
    const headers=currentAfternoonReport.headers||[],rows=currentAfternoonReport.rows||[],map=afternoonColumnMap(headers);
    const role=getRoleInfo(),dss=String((document.getElementById('afternoon-report-dss')||{}).value||'').trim().toUpperCase(),dso=normalizeScopeWallet((document.getElementById('afternoon-report-dso')||{}).value||'');
    const type=String((document.getElementById('afternoon-report-agent-type')||{}).value||'all');
    const q=String((document.getElementById('afternoon-report-search')||{}).value||'').trim().toLowerCase();
    const typeIndex=morningAgentTypeIndex();
    const isZeroB2BRow=r=>isZeroB2B(r,map.totalTxn,map.b2bs,map.b2br);
    const getType=r=>typeIndex.get(reportAgentKey(map.agent>=0?r[map.agent]:''))||{key:'unknown',label:'Not found in Morning'};
    const activeAgents=visibleMorningAgentKeys(currentMorningReport);
    let filtered=filterAfternoonRowsByMorning(rows,headers,activeAgents).filter(r=>canSeeAfternoonRow(r,headers,role,map));if(dss&&map.dso>=0){const allowed=getAssignedDsoWalletsForDss(dss);filtered=filtered.filter(r=>allowed.has(normalizeScopeWallet(r[map.dso])));}if(dso&&map.dso>=0)filtered=filtered.filter(r=>normalizeScopeWallet(r[map.dso])===dso);
    if(type==='zero-b2b')filtered=filtered.filter(isZeroB2BRow);
    if(type==='cash-in'||type==='cash-out')filtered=filtered.filter(r=>getType(r).key===type);
    if(q)filtered=filtered.filter(r=>[map.agent>=0?r[map.agent]:'',map.agentName>=0?r[map.agentName]:''].some(v=>String(v).toLowerCase().includes(q)));
    const totals={balance:0,cashIn:0,cashOut:0,totalTxn:0,b2bs:0,b2br:0},agents=new Set(),zeroB2BAgents=new Set();
    filtered.forEach((r,rowIndex)=>{
        const agentKey=map.agent>=0?String(r[map.agent]??'').trim():'';
        if(agentKey)agents.add(agentKey);
        if(isZeroB2BRow(r))zeroB2BAgents.add(agentKey||('__row_'+rowIndex));
        Object.keys(totals).forEach(k=>{if(map[k]>=0)totals[k]+=parseMorningNumber(r[map[k]]);});
    });
    const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=formatMorningNumber(v);};
    set('afternoon-kpi-agent-count',agents.size);set('afternoon-kpi-balance',totals.balance);set('afternoon-kpi-cash-in',totals.cashIn);set('afternoon-kpi-cash-out',totals.cashOut);set('afternoon-kpi-total-txn',totals.totalTxn);set('afternoon-kpi-b2bs',totals.b2bs);set('afternoon-kpi-b2br',totals.b2br);set('afternoon-kpi-zero-b2b',zeroB2BAgents.size);
    const cols=[
        ...(role.role==='DSO'?[]:[{title:'DSO Wallet',key:'dso',number:false}]),{title:'AGENT',key:'agent',number:false},{title:'AGENTNAME',key:'agentName',number:false},
        {title:'AGENT TYPE',key:'agentType',custom:r=>getType(r).label},
        {title:'BALANCE',key:'balance',number:true},{title:'CASH_IN',key:'cashIn',number:true},{title:'CASH_OUT',key:'cashOut',number:true},
        {title:'TOTAL_TXN',key:'totalTxn',number:true},{title:'B2BS_AMT',key:'b2bs',number:true},{title:'B2BR_AMT',key:'b2br',number:true}
    ].map(c=>({title:c.title,key:c.key,number:c.number===true,value:r=>c.custom?c.custom(r):(map[c.key]>=0?(c.key==='dso'?normalizeScopeWallet(r[map[c.key]]):(c.number?formatMorningNumber(parseMorningNumber(r[map[c.key]])):(r[map[c.key]]??''))):'')}));
    const head=document.getElementById('afternoon-report-head'),body=document.getElementById('afternoon-report-body');
    filtered=applyReportTableUi('afternoon',filtered,cols,isZeroB2BRow,r=>parseMorningNumber(r[map.totalTxn]));
    const table=document.getElementById('afternoon-report-table');if(table){table.style.setProperty('--agent-left',role.role==='DSO'?'0px':'var(--dso-width)');table.style.setProperty('--name-left',role.role==='DSO'?'var(--agent-width)':'calc(var(--dso-width) + var(--agent-width))');}
    if(head)head.innerHTML=reportHeaderHtml('afternoon',cols);
    const visibleRows=reportPageRows('afternoon',filtered);
    if(body)body.innerHTML=filtered.length?visibleRows.map(r=>'<tr class="'+(isZeroB2BRow(r)?'zero-b2b-row':'')+'">'+cols.map(c=>reportCellHtml(c,r)).join('')+'</tr>').join(''):'<tr><td colspan="'+cols.length+'">No matching data found.</td></tr>';
    const wa=document.getElementById('wa-afternoon');wa.hidden=!['Admin','DM','DSO'].includes(role.role);wa.disabled=!filtered.length;
    const dl=document.getElementById('btn-download-afternoon');if(dl)dl.disabled=!filtered.length;
    currentAfternoonReport.filteredRows=filtered;currentAfternoonReport.reportCols=cols;
}
async function downloadAfternoonReport(){
    const rows=currentAfternoonReport.filteredRows||[];if(!rows.length){alert('No Afternoon/Evening Report data is available to download.');return;}
    try{await ensureXlsxSdk();}catch(e){alert('Excel download library could not load. Check your internet connection.');return;}
    const cols=currentAfternoonReport.reportCols||[],headers=cols.map(c=>c.title),output=rows.map(r=>cols.map(c=>c.value(r))),ws=XLSX.utils.aoa_to_sheet([headers,...output]);
    ws['!cols']=headers.map((h,i)=>({wch:Math.min(32,Math.max(String(h).length+2,...output.slice(0,100).map(r=>String(r[i]??'').length+2)))}));
    const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Afternoon Evening');XLSX.writeFile(wb,'Afternoon_Evening_Report.xlsx');
}
document.addEventListener('click',function(e){const panel=document.getElementById('reports-menu-panel');const parent=e.target.closest&&e.target.closest('#nav-reports');if(panel&&!parent&&!e.target.closest('#reports-menu-panel'))panel.classList.remove('open');});
document.addEventListener('DOMContentLoaded',setMorningDefaultDates,{once:true});

/* ---- New Uddokta KYC Tracker ---- */
let kycPictureData='';
let kycRecords=[];
let kycRealtimeRef=null;
let kycCameraStream=null;
let kycStatusSnapshot=null;

function toggleKycMenu(event){
    if(event){event.preventDefault();event.stopPropagation();}
    const panel=document.getElementById('kyc-menu-panel');if(!panel)return;
    const open=!panel.classList.contains('open');
    if(typeof closeVisitMenu==='function')closeVisitMenu();
    if(typeof closeReportsMenu==='function')closeReportsMenu();
    panel.classList.toggle('open',open);
}
function closeKycMenu(){document.getElementById('kyc-menu-panel')?.classList.remove('open');document.documentElement.classList.remove('attendance-open');}
function kycMenuAction(tab){closeKycMenu();switchTab(tab);}
function populateKycDsoWallets(){
    const select=document.getElementById('kyc-dso-wallet');if(!select)return;
    const role=getRoleInfo();let wallets=[];
    if(role.role==='DSO')wallets=[normalizeScopeWallet(role.dsoWallet)];
    else if(role.role==='DSS')wallets=Array.from(getAssignedDsoWalletsForDss(role.dssName));
    else if(role.role==='Admin'||role.role==='DM')for(const wallet of configuredDsoWallets())wallets.push('01332517'+wallet);
    wallets=[...new Set(wallets.map(normalizeScopeWallet).filter(Boolean))].sort((a,b)=>Number(a)-Number(b));
    const current=normalizeScopeWallet(select.value||'');
    select.innerHTML=(role.role==='DSO'?'':'<option value="">Select DSO Wallet</option>')+wallets.map(w=>'<option value="'+escapeMorningHtml(w)+'">'+escapeMorningHtml(w.slice(-3))+'</option>').join('');
    if(role.role==='DSO'){select.value=wallets[0]||'';select.disabled=true;}else{select.disabled=false;if(wallets.includes(current))select.value=current;}
}
function kycAlert(message,type='success'){
    if(document.getElementById('view-kyc-status')?.classList.contains('active')){showLiveUpdateToast(message,type);return;}
    const el=document.getElementById('kyc-alert');if(!el)return;
    el.className='alert alert-'+type;el.textContent=message;el.style.display='block';el.setAttribute('role','status');el.setAttribute('aria-live','polite');
    if(type==='error')el.scrollIntoView({behavior:'smooth',block:'center'});
    clearTimeout(kycAlert.hideTimer);if(type!=='error')kycAlert.hideTimer=setTimeout(()=>{el.style.display='none';},5000);
}
function fileToCompressedKycImage(file){
    return new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onerror=()=>reject(new Error('Picture could not be read.'));
        reader.onload=()=>{const img=new Image();img.onerror=()=>reject(new Error('Invalid picture.'));img.onload=()=>{try{const scale=Math.min(1,900/img.width,900/img.height);const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));const x=c.getContext('2d',{alpha:false});x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';x.drawImage(img,0,0,c.width,c.height);let q=.72,out=c.toDataURL('image/jpeg',q);while(out.length>180000&&q>.30){q-=.07;out=c.toDataURL('image/jpeg',q);}resolve(out);}catch(e){reject(e);}};img.src=reader.result;};reader.readAsDataURL(file);
    });
}
function startKycShopCamera(){
    if(/Android/i.test(navigator.userAgent||'')){
        document.getElementById('kyc-native-photo')?.click();
        return;
    }
    return startKycBrowserCamera();
}
async function startKycBrowserCamera(){
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){kycAlert('Camera is not supported in this browser.','error');return;}
    stopKycShopCamera();kycPictureData='';
    const video=document.getElementById('kyc-camera-video'),preview=document.getElementById('kyc-picture-preview'),start=document.getElementById('btn-kyc-camera-start'),capture=document.getElementById('btn-kyc-camera-capture'),retake=document.getElementById('btn-kyc-camera-retake');
    try{
        kycCameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false});
        video.srcObject=kycCameraStream;await video.play();video.style.display='block';if(preview){preview.src='';preview.style.display='none';}start?.classList.add('hidden');capture?.classList.remove('hidden');retake?.classList.add('hidden');
    }catch(e){kycCameraStream=null;kycAlert('Camera permission দিন এবং আবার চেষ্টা করুন।','error');}
}
function stopKycShopCamera(){
    if(kycCameraStream){kycCameraStream.getTracks().forEach(t=>t.stop());kycCameraStream=null;}
    const video=document.getElementById('kyc-camera-video');if(video){video.pause();video.srcObject=null;video.style.display='none';}
}
function captureKycShopPhoto(){
    const video=document.getElementById('kyc-camera-video'),canvas=document.getElementById('kyc-camera-canvas'),preview=document.getElementById('kyc-picture-preview');
    if(!video||!canvas||!video.videoWidth){kycAlert('আগে camera চালু করুন।','error');return;}
    const scale=Math.min(1,900/video.videoWidth,900/video.videoHeight);canvas.width=Math.max(1,Math.round(video.videoWidth*scale));canvas.height=Math.max(1,Math.round(video.videoHeight*scale));const x=canvas.getContext('2d',{alpha:false});x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';x.drawImage(video,0,0,canvas.width,canvas.height);let q=.72,out=canvas.toDataURL('image/jpeg',q);while(out.length>180000&&q>.30){q-=.07;out=canvas.toDataURL('image/jpeg',q);}kycPictureData=out;stopKycShopCamera();if(preview){preview.src=out;preview.style.display='block';}document.getElementById('btn-kyc-camera-start')?.classList.add('hidden');document.getElementById('btn-kyc-camera-capture')?.classList.add('hidden');document.getElementById('btn-kyc-camera-retake')?.classList.remove('hidden');
}
function resetKycShopPhoto(){
    kycPictureData='';const preview=document.getElementById('kyc-picture-preview');if(preview){preview.src='';preview.style.display='none';}document.getElementById('btn-kyc-camera-retake')?.classList.add('hidden');document.getElementById('btn-kyc-camera-start')?.classList.remove('hidden');startKycShopCamera();
}
let kycLocationInFlight=null;
async function fetchKycLocation(showError=true){
    const btn=document.getElementById('btn-kyc-location'),name=document.getElementById('kyc-location-name'),value=document.getElementById('kyc-location');
    if(!name||!value)return;
    if(kycLocationInFlight)return kycLocationInFlight;
    kycLocationInFlight=(async()=>{
    if(btn){btn.disabled=true;btn.textContent='Getting GPS… Allow location if asked';}
    name.placeholder='Getting accurate GPS...';
    try{
        const pos=await getAccuratePosition(),lat=pos.coords.latitude,lon=pos.coords.longitude;
        value.value=lat.toFixed(7)+','+lon.toFixed(7);
        name.value='GPS: '+value.value;name.dataset.fullName=name.value;
        name.placeholder='Finding location name...';
        const capturedCoords=value.value;
        reverseGeocodeFallback(lat,lon).then(resolved=>{
            if(resolved&&value.value===capturedCoords){name.value=resolved.short;name.dataset.fullName=resolved.full;name.title=resolved.full+' • GPS accuracy '+locationAccuracyText(pos);}
        }).catch(()=>{});
        name.dataset.accuracy=String(Math.round(pos.coords.accuracy));
        name.title='GPS accuracy '+locationAccuracyText(pos);
        showLocationAccuracy(name,pos);
    }catch(e){if(!value.value){name.value='';name.dataset.fullName='';name.placeholder=e.code===1?'Location blocked — Allow in site settings':'GPS not found — press Get Location again';}if(showError)kycAlert(e.message||'GPS পাওয়া যায়নি।','error');}
    finally{if(btn){btn.disabled=false;btn.textContent='📍 Get Location';}}
    })();
    try{return await kycLocationInFlight;}finally{kycLocationInFlight=null;}
}
function getDssNameForWallet(wallet){
    const w=normalizeScopeWallet(wallet);for(const [dss,set] of dssDsoAssignmentIndex.entries()){if(set&&set.has(w))return dss;}return '';
}
function clearKycForm(){
    document.getElementById('kyc-form')?.reset();kycPictureData='';stopKycShopCamera();
    const p=document.getElementById('kyc-picture-preview');if(p){p.src='';p.style.display='none';}
    document.getElementById('btn-kyc-camera-start')?.classList.remove('hidden');document.getElementById('btn-kyc-camera-capture')?.classList.add('hidden');document.getElementById('btn-kyc-camera-retake')?.classList.add('hidden');
    const n=document.getElementById('kyc-location-name'),v=document.getElementById('kyc-location');if(n){n.value='';n.dataset.fullName='';n.dataset.accuracy='';}if(v)v.value='';populateKycDsoWallets();
}
const kycAttemptTokens=new Map();
let kycSubmitBusy=false;
function normalizeKycNumber(value){let number=normalizeUddoktaNumber(value);if(number.length===13&&number.startsWith('880'))number=number.slice(2);if(number.length===15&&number.startsWith('00880'))number=number.slice(4);return number;}
function kycAttempt(number){const key='dms-kyc-attempt:'+String(currentUser||'')+':'+number;let token=kycAttemptTokens.get(key);try{token=token||localStorage.getItem(key)}catch(_){}if(!token){token=typeof crypto.randomUUID==='function'?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('');kycAttemptTokens.set(key,token);try{localStorage.setItem(key,token)}catch(_){}}return {key,token};}
function clearKycAttempt(attempt){kycAttemptTokens.delete(attempt.key);try{localStorage.removeItem(attempt.key)}catch(_){}}
function kycIsOwnAttempt(record,token,user){return !!record&&record.submissionToken===token&&String(record.submittedBy||'')===String(user);}
function assertKycNumberAvailable(records,number,id,token,user){for(const [key,record] of Object.entries(records||{})){if(!record||typeof record!=='object')continue;if(normalizeKycNumber(record.uddoktaNumber)!==number)continue;if(key===id&&kycIsOwnAttempt(record,token,user))continue;throw Error('এই Uddokta Number-এর KYC আগে জমা হয়েছে বা জমা হচ্ছে। একই নম্বর আবার নেওয়া যাবে না।');}}
async function readKycServer(path){const response=await visitRestRequest(path,'GET',null,{},12000);return response.data;}
async function claimUniqueKyc(record,user){
 const id=record.id,number=record.uddoktaNumber,token=record.submissionToken,path='new_uddokta_kyc/'+id;
 const all=await readKycServer('new_uddokta_kyc');assertKycNumberAvailable(all,number,id,token,user);
 const existing=all?.[id];
 if(existing){if(!kycIsOwnAttempt(existing,token,user))throw Error('এই Uddokta Number আগে জমা হয়েছে।');return existing;}
 let result;
 try{
  // The database write rule atomically allows only a new claim or the same
  // pending attempt. If-Match would also require direct read permission, which
  // field users intentionally do not have. Never open reads to obtain an ETag.
  result=await visitRestRequest(path,'PUT',{...record,hasPhoto:false,submissionState:'pending'},{},12000);
 }catch(error){
  if(![401,403].includes(Number(error?.status)))throw error;
  const current=await readKycServer(path);
  if(current&&kycIsOwnAttempt(current,token,user))return current;
  throw Error('এই নম্বরে KYC আগে জমা আছে অথবা নির্বাচিত Wallet-এ অনুমতি নেই। Admin-এর সঙ্গে যাচাই করুন।');
 }

 // Firebase resolves ServerValue.TIMESTAMP on this first write. Reusing the
 // request's placeholder on completion changes immutable createdAt and is denied.
 let claimed=result.data;
 if(!claimed||claimed.id!==id||!kycIsOwnAttempt(claimed,token,user)||!Number.isFinite(claimed.createdAt))claimed=await readKycServer(path);
 if(!claimed||claimed.id!==id||!kycIsOwnAttempt(claimed,token,user)||!Number.isFinite(claimed.createdAt))throw Error('KYC reservation যাচাই হয়নি। একই form রেখে আবার Submit করুন।');
 return claimed;
}
async function verifyKycSaved(id,token,user){try{const saved=await readKycServer('new_uddokta_kyc/'+id);return !!(saved&&saved.id===id&&saved.hasPhoto&&saved.submissionState==='complete'&&kycIsOwnAttempt(saved,token,user));}catch(_){return false;}}
async function submitKyc(event){
 event?.preventDefault();
 try { return await submitKycCore(); }
 catch(error){kycAlert('KYC submit হয়নি: '+(error?.message||'আবার চেষ্টা করুন।'),'error');}
}
async function submitKycCore(){
 if(kycSubmitBusy){kycAlert('KYC জমা হচ্ছে। একটু অপেক্ষা করুন।','success');return;}
 const form=document.getElementById('kyc-form');
 if(!form){kycAlert('KYC form পাওয়া যায়নি। পেজ Refresh করুন।','error');return;}
 if(!form.checkValidity()){
  const field=Array.from(form.elements).find(el=>el.willValidate&&!el.validity.valid);
  const label=field?.closest('.form-group')?.querySelector('label')?.textContent?.trim()||'প্রয়োজনীয় তথ্য';
  kycAlert(label+' পূরণ করুন।','error');field?.focus();form.reportValidity();return;
 }
 if(!db){kycAlert('Database সংযোগ হয়নি। Internet চালু রেখে আবার চেষ্টা করুন।','error');return;}
 const contact=normalizeKycNumber(document.getElementById('kyc-owner-contact').value),uddoktaNumber=normalizeKycNumber(document.getElementById('kyc-uddokta-number').value),selectedDsoWallet=normalizeScopeWallet(document.getElementById('kyc-dso-wallet').value||'');
 if(!selectedDsoWallet){kycAlert('DSO Wallet নির্বাচন করুন।','error');return;}const role=getRoleInfo();if(role.role==='DSO'&&selectedDsoWallet!==normalizeScopeWallet(role.dsoWallet)){kycAlert('নিজের DSO Wallet ছাড়া submit করা যাবে না।','error');return;}if(role.role==='DSS'&&!getAssignedDsoWalletsForDss(role.dssName).has(selectedDsoWallet)){kycAlert('শুধু assigned DSO Wallet নির্বাচন করা যাবে।','error');return;}
 if(!/^01\d{9}$/.test(uddoktaNumber)){kycAlert('সঠিক ১১ সংখ্যার Uddokta Number দিন।','error');return;}if(!/^01\d{9}$/.test(contact)){kycAlert('সঠিক ১১ সংখ্যার Owner Contact Number দিন।','error');return;}if(!kycPictureData){kycAlert('Camera দিয়ে Shop Photo তুলুন।','error');return;}
 const gps=document.getElementById('kyc-location').value.trim(),locationNameInput=document.getElementById('kyc-location-name'),locationName=(locationNameInput.dataset.fullName||locationNameInput.value).trim();if(!gps||!locationName){kycAlert('Location নিতে হবে।','error');return;}
 const submitGeneration=appSessionGeneration,user=String(currentUser||''),btn=document.getElementById('btn-kyc-submit'),attempt=kycAttempt(uddoktaNumber),id='kyc_'+uddoktaNumber;kycSubmitBusy=true;if(btn){btn.disabled=true;btn.textContent='Duplicate যাচাই হচ্ছে…';}
 try{
  if(navigator.onLine===false)throw Error('Internet নেই। সংযোগ ফিরলে আবার Submit করুন।');
  const collectedAt=new Date().toLocaleString('en-GB',{timeZone:'Asia/Dhaka',hour12:true}),dssName=role.role==='DSS'?String(role.dssName||'').trim().toUpperCase():getDssNameForWallet(selectedDsoWallet);
  const record={id,collectionDate:getDhakaToday(),dsoWallet:selectedDsoWallet,uddoktaNumber,shopName:document.getElementById('kyc-shop-name').value.trim(),ownerName:document.getElementById('kyc-owner-name').value.trim(),ownerContact:contact,thana:document.getElementById('kyc-thana').value.trim(),bazarName:document.getElementById('kyc-bazar-name').value.trim(),locationName,gps,submittedBy:user,submitterRole:role.role,dmId:'zahangir',dssName,status:'Collected',collectedAt,submittedAt:collectedAt,rejectionReason:'',hasPhoto:true,submissionToken:attempt.token,submissionState:'complete',createdAt:firebase.database.ServerValue.TIMESTAMP,updatedAt:firebase.database.ServerValue.TIMESTAMP};
  const claimed=await claimUniqueKyc(record,user);if(submitGeneration!==appSessionGeneration)return;
  let saved=claimed.submissionState==='complete'&&claimed.hasPhoto===true;
  if(!saved){if(btn)btn.textContent='Saving KYC…';const updates={};updates['new_uddokta_kyc/'+id]={...record,createdAt:claimed.createdAt};updates['new_uddokta_kyc_photos/'+id]=kycPictureData;try{await visitRestRequest('','PATCH',updates,{},18000);saved=true;}catch(_){saved=await verifyKycSaved(id,attempt.token,user);if(!saved)throw Error('Server confirmation পাওয়া যায়নি। একই নম্বরের form রেখে আবার Submit করুন; duplicate হবে না।');}}
  if(submitGeneration!==appSessionGeneration)return;clearKycAttempt(attempt);db.ref('dms_live_update_signal').set({type:'kyc',revision:firebase.database.ServerValue.TIMESTAMP,recordId:id}).catch(()=>{});clearKycForm();kycAlert('KYC successfully submitted. Current Status: Collected','success');setTimeout(()=>{if(submitGeneration===appSessionGeneration)switchTab('kyc-status');},350);
 }catch(e){if(submitGeneration===appSessionGeneration)kycAlert('KYC submit হয়নি: '+e.message,'error');}finally{kycSubmitBusy=false;if(btn){btn.disabled=false;btn.textContent='Submit KYC';}}
}
function canSeeKycRecord(r){
    if(!currentUser||!r||r.submissionState==='pending')return false;
    const role=getRoleInfo(),wallet=normalizeScopeWallet(r.dsoWallet||'');
    if(role.role==='Admin')return true;
    if(role.role==='DM')return String(r.dmId||'zahangir').trim().toLowerCase()===String(currentUser).trim().toLowerCase();
    if(role.role==='DSS')return getAssignedDsoWalletsForDss(role.dssName).has(wallet);
    if(role.role==='DSO')return !!wallet&&wallet===normalizeScopeWallet(role.dsoWallet);
    return false;
}
let kycPaintTimer=null;
let kycSnapshotLoaded=false,kycSnapshotBusy=false,kycSnapshotError='',kycSnapshotJob=null,kycSnapshotRevision=0;
function applyKycSnapshot(data){
    kycRecords=Object.keys(data||{}).map(id=>Object.assign({id},data[id]||{})).sort((a,b)=>Number(b.createdAt||0)-Number(a.createdAt||0));
    kycSnapshotLoaded=true;kycSnapshotError='';renderKycStatus();
}
function refreshKycSnapshot(){
    if(!currentUser)return Promise.resolve(false);
    const user=currentUser,generation=appSessionGeneration,revision=kycSnapshotRevision;
    if(kycSnapshotJob&&kycSnapshotJob.generation===generation)return kycSnapshotJob.promise;
    kycSnapshotBusy=true;kycSnapshotError='';renderKycStatus();
    const job={generation,promise:null};
    job.promise=firebaseRestReadFresh('new_uddokta_kyc').then(data=>{
        if(currentUser!==user||appSessionGeneration!==generation)return false;
        if(revision===kycSnapshotRevision)applyKycSnapshot(data);return true;
    }).catch(error=>{
        if(currentUser!==user||appSessionGeneration!==generation)return false;
        kycSnapshotError=error.message||'Server connection failed';return false;
    }).finally(()=>{
        if(kycSnapshotJob===job){kycSnapshotJob=null;kycSnapshotBusy=false;if(currentUser===user&&appSessionGeneration===generation)renderKycStatus();}
    });
    kycSnapshotJob=job;return job.promise;
}
function startKycRealtime(){
    if(!db||!currentUser||kycRealtimeRef)return;
    const user=currentUser,generation=appSessionGeneration;
    const ref=db.ref('new_uddokta_kyc');kycRealtimeRef=ref;
    ref.on('value',snapshot=>{
        if(currentUser!==user||appSessionGeneration!==generation)return;
        clearTimeout(kycPaintTimer);kycSnapshotRevision++;applyKycSnapshot(snapshot.val());
    },error=>{
        if(kycRealtimeRef===ref){ref.off();kycRealtimeRef=null;}
        if(currentUser!==user||appSessionGeneration!==generation)return;
        kycSnapshotError=error.message||'Live connection failed';refreshKycSnapshot();
    });
}

function normalizeKycStatus(status){return !status||status==='Submitted'?'Collected':String(status);}
const kycStatusPendingIds=new Set();
function normalizeKycWhatsAppNumber(value){
    const number=String(value||'').trim().replace(/[\s()-]/g,'');
    if(/^01[3-9]\d{8}$/.test(number))return '88'+number;
    if(/^\+?8801[3-9]\d{8}$/.test(number))return number.replace(/^\+/,'');
    return '';
}
function openKycWhatsAppUpdate(button){
    if(getRoleInfo().role!=='Admin')return;
    const id=button.dataset.kycWhatsappId;
    const record=kycRecords.find(row=>String(row.id)===id);
    if(!record?.statusUpdatedAt||kycStatusPendingIds.has(id))return;
    const submitter=String(record.submittedBy||'').trim();
    if(!submitter){kycAlert('KYC জমাদানকারীর User ID পাওয়া যায়নি।','error');return;}
    const suggested=normalizeKycWhatsAppNumber(submitter);
    const entered=prompt('KYC জমাদানকারী ('+submitter+')-এর WhatsApp নম্বর নিশ্চিত করুন:',suggested?'+'+suggested:'');
    if(entered===null)return;
    const number=normalizeKycWhatsAppNumber(entered);
    if(!number){kycAlert('সঠিক বাংলাদেশি WhatsApp নম্বর দিন।','error');return;}
    const message=[
        'DMS KYC আপডেট: আপনার '+(record.collectionDate?record.collectionDate+' তারিখে ':'')+'জমা দেওয়া KYC-এর বর্তমান স্ট্যাটাস '+normalizeKycStatus(record.status)+'।',
        'Uddokta Number: '+(String(record.uddoktaNumber??'').trim()||'—'),
        'Shop Name: '+(String(record.shopName??'').trim()||'—'),
        'বিস্তারিত DMS-এর KYC Status-এ দেখুন।'
    ].join('\n');
    window.open('https://wa.me/'+number+'?text='+encodeURIComponent(message),'_blank','noopener,noreferrer');
}

function kycStatusControl(r){
    const current=normalizeKycStatus(r.status),role=getRoleInfo();
    const mark=r.statusUpdatedAt && current!=='Collected' ? '<span class="kyc-status-confirmed" title="Status saved" aria-label="Status saved">✓</span>' : '';
    if(role.role!=='Admin')return '<span class="status-badge">'+escapeMorningHtml(current)+'</span> '+mark;
    const states=['Collected','Admin Receive','Mail Send','In Portal','Active','Rejection'],selectId='kyc-status-select-'+String(r.id).replace(/[^a-zA-Z0-9_-]/g,'');
    const busy=kycStatusPendingIds.has(String(r.id));
    const whatsappButton=r.statusUpdatedAt&&String(r.submittedBy||'').trim()
        ? '<button type="button" class="btn btn-sm" data-kyc-whatsapp-id="'+escapeMorningHtml(r.id)+'" onclick="openKycWhatsAppUpdate(this)"'+(busy?' disabled':'')+'>Send WhatsApp Update</button>'
        : '';

    return '<div class="kyc-status-control"><select id="'+selectId+'" class="kyc-status-select"'+(busy?' disabled':'')+'>'+states.map(state=>'<option value="'+state+'"'+(state===current?' selected':'')+'>'+state+'</option>').join('')+'</select><button type="button" class="btn btn-sm kyc-status-update-btn"'+(busy?' disabled':'')+' onclick="submitKycStatusUpdate(\''+escapeMorningHtml(r.id)+'\',\''+selectId+'\',this)">'+(busy?'Updating...':'Update Status')+'</button>'+mark+whatsappButton+'</div>';
}
function kycStatusDateField(status){return {'Collected':'collectedAt','Admin Receive':'adminReceiveAt','Mail Send':'mailSendAt','In Portal':'inPortalAt','Active':'activeAt','Rejection':'rejectionAt'}[normalizeKycStatus(status)]||'statusUpdatedAt';}
function kycStatusDate(r){return r[kycStatusDateField(r.status)]||r.statusUpdatedAt||r.collectedAt||r.submittedAt||r.collectionDate||'—';}
function kycHistoryKey(status){return {'Collected':'collected','Admin Receive':'adminReceive','Mail Send':'mailSend','In Portal':'inPortal','Active':'active','Rejection':'rejection'}[normalizeKycStatus(status)]||'status';}
function getKycStatusHistoryEntries(r){
    const stages=[['Collected',r.collectedAt||r.submittedAt||r.collectionDate],['Admin Receive',r.adminReceiveAt],['Mail Send',r.mailSendAt],['In Portal',r.inPortalAt],['Active',r.activeAt],['Rejection',r.rejectionAt]].filter(x=>x[1]);
    const events=Object.values(r.statusHistory||{}).filter(e=>e&&e.status&&e.at).sort((a,b)=>Number(a.timestamp||0)-Number(b.timestamp||0));
    const old=stages.filter(([status,at])=>!events.some(e=>normalizeKycStatus(e.status)===status&&e.at===at));
    return old.concat(events.map(e=>[normalizeKycStatus(e.status),e.at+(e.by?' · '+e.by:'')+(e.reason?' · '+e.reason:'')]));
}

function kycStatusHistoryHtml(r){
    return getKycStatusHistoryEntries(r).length?'<button type="button" class="kyc-history-view-btn" title="View all status history" aria-label="View all status history" onclick="showKycStatusHistory(\''+escapeMorningHtml(r.id)+'\')">🕘</button>':'—';
}
function showKycStatusHistory(id){kycPhotoViewToken++;
    const r=kycRecords.find(x=>String(x.id)===String(id)),modal=document.getElementById('visit-details-modal'),box=document.getElementById('visit-details-content');if(!r||!canSeeKycRecord(r)||!modal||!box)return;
    const items=getKycStatusHistoryEntries(r),title=escapeMorningHtml(r.shopName||r.uddoktaNumber||'KYC');
    document.getElementById('visit-details-title').textContent='KYC Status History';
    box.innerHTML='<div style="color:#64748b;font-size:.84rem">'+title+' · '+escapeMorningHtml(r.uddoktaNumber||'')+'</div><div class="kyc-history-popup-list">'+(items.length?items.map(x=>'<div class="kyc-history-popup-row"><b>'+escapeMorningHtml(x[0])+'</b><span>'+escapeMorningHtml(x[1])+'</span></div>').join(''):'<div class="empty-state">No history found.</div>')+'</div>';
    modal.classList.remove('hidden');
}
function kycShortCollectionDate(value){
 const raw=String(value||''),match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
 if(!match)return raw||'—';
 const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
 const date=new Date(Date.UTC(year,month-1,day));
 if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return raw;
 return match[3]+'-'+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][month-1]+'-'+match[1].slice(-2);
}
function kycTruncated(value,maxLength){const text=String(value||'—'),short=maxLength&&text.length>maxLength?text.slice(0,maxLength-1)+'…':text;return '<span class="kyc-truncate" title="'+escapeMorningHtml(text)+'">'+escapeMorningHtml(short)+'</span>';}
function getFilteredKycRows(applyStatus=true){
 const value=id=>String((document.getElementById(id)||{}).value||'');
 const date=value('kyc-filter-date'),month=value('kyc-filter-month'),q=value('kyc-filter-search').trim().toLowerCase(),dss=value('kyc-filter-dss'),dso=value('kyc-filter-dso'),dm=value('kyc-filter-dm'),status=value('kyc-filter-status');
    let rows=kycRecords.filter(canSeeKycRecord).filter(r=>(!dss||kycDss(r)===dss)&&(!dso||normalizeScopeWallet(r.dsoWallet)===dso)&&(!dm||String(r.dmId||'zahangir').toLowerCase()===dm));if(!q&&date)rows=rows.filter(r=>String(r.collectionDate||'')===date);if(!q&&month)rows=rows.filter(r=>String(r.collectionDate||'').slice(0,7)===month);if(q)rows=rows.filter(r=>[r.dsoWallet,r.uddoktaNumber,r.shopName,r.ownerName,r.ownerContact,r.thana,r.bazarName,r.locationName,r.submittedBy].some(v=>String(v||'').toLowerCase().includes(q)));
 if(applyStatus&&status)rows=rows.filter(r=>normalizeKycStatus(r.status)===status);
 return rows;
}
async function downloadKycExcel(button){
 const user=currentUser,generation=appSessionGeneration;
 if(!user)return;
 if(button){button.disabled=true;button.textContent='Downloading…';}
 try{
  await ensureXlsxSdk();
  if(currentUser!==user||appSessionGeneration!==generation)return;
  const rows=getFilteredKycRows();
  if(!rows.length){kycAlert('Download করার মতো data নেই।','info');return;}
  const headers=['Collection Date','DSO Wallet','Uddokta Number','Shop Name','Owner Name','Contact Number','Thana','Bazar Name','Picture','Location','GPS','Submitted By','Current Status','Status Date','Rejection Reason'];
  const data=rows.map(r=>[r.collectionDate||'',String(r.dsoWallet||''),String(r.uddoktaNumber||''),r.shopName||'',r.ownerName||'',String(r.ownerContact||''),r.thana||'',r.bazarName||'',r.hasPhoto?'Available':'',r.locationName||'',r.gps||'',r.submittedBy||'',normalizeKycStatus(r.status),kycStatusDate(r),r.rejectionReason||'']);
  const sheet=XLSX.utils.aoa_to_sheet([headers,...data]);sheet['!cols']=headers.map((_,i)=>({wch:[12,15,18,26,26,18,22,26,12,35,25,18,18,20,30][i]}));sheet['!autofilter']={ref:sheet['!ref']};
  const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,sheet,'KYC Status');XLSX.writeFile(book,'KYC_Status_'+getDhakaToday()+'_All_Records.xlsx');
 }catch(e){console.warn('KYC Excel download failed:',e);kycAlert('Excel download হয়নি। Internet পরীক্ষা করে আবার চেষ্টা করুন।','error');}
 finally{if(button){button.disabled=false;button.textContent='↓ Excel';}}
}
function getKycSummaryCards(rows){
    const states=rows.map(r=>normalizeKycStatus(r.status));
    const count=status=>states.filter(x=>x===status).length;
    const adminReceived=count('Admin Receive'),mailSent=count('Mail Send'),inPortal=count('In Portal'),active=count('Active'),rejection=count('Rejection');
    const totalAdminReceived=adminReceived+mailSent+inPortal+active+rejection;
    return [['Total Collection',rows.length],['Total Admin Received',totalAdminReceived],['Admin Received Pending',rows.length-totalAdminReceived],['Admin In Hand',adminReceived],['Mail Send',mailSent],['In Portal',inPortal],['Active',active],['Active Pending',totalAdminReceived-active],['Rejection',rejection]];
}
function renderKycStatus(){
    const body=document.getElementById('kyc-status-body');if(!body)return;setupReportFilters('kyc');
    const date=String((document.getElementById('kyc-filter-date')||{}).value||''),month=String((document.getElementById('kyc-filter-month')||{}).value||''),status=String((document.getElementById('kyc-filter-status')||{}).value||''),q=String((document.getElementById('kyc-filter-search')||{}).value||'').trim().toLowerCase();
    const dss=document.getElementById('kyc-filter-dss').value,dso=document.getElementById('kyc-filter-dso').value,dm=document.getElementById('kyc-filter-dm').value;
    let rows=getFilteredKycRows();
    const cards=getKycSummaryCards(rows);
    document.getElementById('kyc-summary').innerHTML=cards.map(([label,count])=>'<div class="card"><span>'+label+'</span><b>'+count+'</b></div>').join('');
    const signature=[date,month,status,q,dss,dso,dm,kycStatusPageSize].join('|');if(signature!==kycFilterSignature){kycStatusPage=1;kycFilterSignature=signature;}
    const pages=Math.max(1,Math.ceil(rows.length/kycStatusPageSize));kycStatusPage=Math.min(kycStatusPage,pages);
    document.getElementById('kyc-page-controls').innerHTML='<label>Rows <select aria-label="KYC rows per page" onchange="kycStatusPageSize=Number(this.value);kycStatusPage=1;renderKycStatus()">'+[25,50,100].map(n=>'<option value="'+n+'"'+(n===kycStatusPageSize?' selected':'')+'>'+n+'</option>').join('')+'</select></label><button type="button" class="btn btn-sm btn-sec" '+(kycStatusPage===1?'disabled':'')+' onclick="kycStatusPage--;renderKycStatus()">Previous</button><span>'+kycStatusPage+' / '+pages+' · '+rows.length+' records</span><button type="button" class="btn btn-sm btn-sec" '+(kycStatusPage===pages?'disabled':'')+' onclick="kycStatusPage++;renderKycStatus()">Next</button>';
    rows=rows.slice((kycStatusPage-1)*kycStatusPageSize,kycStatusPage*kycStatusPageSize);
    body.innerHTML=rows.length?rows.map(r=>'<tr><td data-label="Collection Date" class="kyc-collection-date" title="'+escapeMorningHtml(r.collectionDate||'')+'">'+escapeMorningHtml(kycShortCollectionDate(r.collectionDate))+'</td><td data-label="DSO Wallet">'+escapeMorningHtml(r.dsoWallet?String(r.dsoWallet).slice(-3):'')+'</td><td data-label="Uddokta Number">'+escapeMorningHtml(r.uddoktaNumber||'')+(getRoleInfo().role==='Admin'&&r.submissionState!=='pending'?'<button type="button" class="btn btn-sm btn-sec" data-kyc-number-id="'+escapeMorningHtml(r.id)+'" onclick="editKycNumber(this)"'+(kycStatusPendingIds.has(String(r.id))?' disabled':'')+'>Edit</button>':'')+'</td><td data-label="Shop Name">'+kycTruncated(r.shopName)+'</td><td data-label="Owner Name">'+kycTruncated(r.ownerName,22)+'</td><td data-label="Contact Number">'+escapeMorningHtml(r.ownerContact||'')+'</td><td data-label="Thana">'+kycTruncated(r.thana)+'</td><td data-label="Bazar Name">'+kycTruncated(r.bazarName,22)+'</td><td data-label="Picture">'+(r.hasPhoto?'<button type="button" class="btn btn-sm btn-sec" onclick="showKycPicture(\''+escapeMorningHtml(r.id)+'\')">View</button>':'—')+'</td><td data-label="Location">'+kycTruncated(r.locationName||r.gps)+'</td><td data-label="Submitted By">'+escapeMorningHtml(r.submittedBy||'')+'</td><td data-label="Current Status">'+kycStatusControl(r)+'</td><td data-label="Status Date">'+escapeMorningHtml(kycStatusDate(r))+'</td><td data-label="Status History" class="kyc-status-history">'+kycStatusHistoryHtml(r)+'</td><td data-label="Rejection Reason" class="kyc-reason">'+escapeMorningHtml(r.rejectionReason||'—')+'</td></tr>').join(''):'<tr><td colspan="15" class="empty-state">'+(kycSnapshotError?'KYC data load হয়নি: '+escapeMorningHtml(kycSnapshotError)+' — Refresh চাপুন।':!kycSnapshotLoaded?'Loading KYC records…':'No KYC record found.')+'</td></tr>';
}
async function editKycNumber(button){
    if(getRoleInfo().role!=='Admin')return;
    const id=button.dataset.kycNumberId;
    const record=kycRecords.find(row=>String(row.id)===id);
    if(!record||kycStatusPendingIds.has(id))return;
    const oldNumber=String(record.uddoktaNumber??'');
    const entered=prompt('নতুন Uddokta Number লিখুন:',oldNumber);
    if(entered===null)return;
    const newNumber=normalizeKycNumber(entered);
    if(!/^01[0-9]{9}$/.test(newNumber)){kycAlert('সঠিক ১১ সংখ্যার উদ্যোক্তা নম্বর দিন।','error');return;}
    if(newNumber===oldNumber)return;
    if(!confirm(oldNumber+' → '+newNumber+'। এই KYC-এর নম্বর বদলাবেন?'))return;
    const generation=appSessionGeneration;
    kycStatusPendingIds.add(id);renderKycStatus();
    try{
        const auth=window.firebase?.auth?.()?.currentUser;
        if(!auth)throw Error('আবার Sign in করুন।');
        const result=await authServerRequest('/admin/kyc-number',{idToken:await auth.getIdToken(),recordId:id,oldNumber,newNumber});
        if(generation!==appSessionGeneration)return;
        const current=kycRecords.find(row=>String(row.id)===id);
        if(current&&result.record)Object.assign(current,result.record);
        firebaseRestWrite('dms_live_update_signal',JSON.stringify({type:'kyc-status',revision:Date.now(),recordId:id}),'PUT',null,8000).catch(()=>{});
        kycAlert('উদ্যোক্তা নম্বর আপডেট হয়েছে।','success');
    }catch(error){
        if(generation===appSessionGeneration)kycAlert(error.message||'উদ্যোক্তা নম্বর সেভ হয়নি।','error');
    }finally{
        kycStatusPendingIds.delete(id);
        if(generation===appSessionGeneration)renderKycStatus();
    }
}
function submitKycStatusUpdate(id,selectId,button){const select=document.getElementById(selectId);if(!select){kycAlert('Status selection পাওয়া যায়নি। আবার চেষ্টা করুন।','error');return;}updateKycStatus(id,select.value,button,select);}
async function updateKycStatus(id,status,button,select){
    id=String(id);
    const allowed=['Collected','Admin Receive','Mail Send','In Portal','Active','Rejection'];
    if(getRoleInfo().role!=='Admin'){kycAlert('শুধু Admin KYC Status update করতে পারবেন।','error');return;}
    status=normalizeKycStatus(status);if(!allowed.includes(status)){kycAlert('সঠিক Status নির্বাচন করুন।','error');return;}
    if(kycStatusPendingIds.has(id))return;
    const record=kycRecords.find(r=>String(r.id)===id);
    if(!record){kycAlert('KYC record পাওয়া যায়নি। Refresh করে আবার চেষ্টা করুন।','error');return;}
    if(normalizeKycStatus(record.status)===status){kycAlert('এই Status ইতোমধ্যে selected আছে।','error');return;}
    let reason='';
    if(status==='Rejection'){
        reason=(prompt('Rejection reason লিখুন:',record.rejectionReason||'')||'').trim();
        if(!reason){renderKycStatus();kycAlert('Rejection reason বাধ্যতামূলক।','error');return;}
    }
    kycStatusPendingIds.add(id);renderKycStatus();
    const path='new_uddokta_kyc/'+id;
    let acknowledged=false;
    try{
        const now=new Date().toLocaleString('en-GB',{timeZone:'Asia/Dhaka',hour12:true}),nowMs=Date.now();
        const payload={status,rejectionReason:status==='Rejection'?reason:'',statusUpdatedBy:String(currentUser||'admin'),statusUpdatedAt:now,updatedAt:nowMs};
        payload[kycStatusDateField(status)]=now;
        const historyId=String(nowMs)+'_'+Math.random().toString(36).slice(2,10);
        const historyEvent={status,at:now,timestamp:nowMs,by:String(currentUser),reason:status==='Rejection'?reason:''};
        payload['statusHistory/'+historyId]=historyEvent;
        try{
            await firebaseRestWrite(path,JSON.stringify(payload),'PATCH',null,16000);
            acknowledged=true;
        }catch(writeError){
            // A timed-out response may still be committed. Check before reporting failure.
            const saved=await firebaseRestReadFresh(path,'?_='+Date.now());
            if(!saved||normalizeKycStatus(saved.status)!==status)throw writeError;
            acknowledged=true;
        }
        // HTTP success acknowledges persistence. A follow-up read can fail on mobile
        // networks without undoing the already saved status.
        let confirmed=null;
        try{confirmed=await firebaseRestReadFresh(path,'?_='+Date.now());}catch(e){console.warn('KYC readback unavailable after acknowledged save:',e);}
        if(confirmed && normalizeKycStatus(confirmed.status)!==status)
            throw new Error('Server status differs. Refresh and try again.');
        const current=kycRecords.find(r=>String(r.id)===id);
        if(current){Object.assign(current,confirmed||payload);if(!confirmed){current.statusHistory=Object.assign({},current.statusHistory||{},{[historyId]:historyEvent});delete current['statusHistory/'+historyId];}}
        firebaseRestWrite('dms_live_update_signal',JSON.stringify({type:'kyc-status',revision:Date.now(),recordId:id,status}),'PUT',null,8000).catch(()=>{});
        kycAlert('Current Status সফলভাবে '+status+' হয়েছে ✓','success');
    }catch(error){
        // Never roll the UI back after a server acknowledgement.
        if(acknowledged){
            try{const saved=await firebaseRestReadFresh(path,'?_='+Date.now());if(saved){const current=kycRecords.find(r=>String(r.id)===id);if(current)Object.assign(current,saved);}}catch(_){}
        }
        kycAlert('Status নিশ্চিত হয়নি: '+String(error&&error.message||'Server error')+'। আবার Refresh করুন।','error');
    }finally{
        kycStatusPendingIds.delete(id);renderKycStatus();
    }
}
async function showKycPicture(id){
    const r=kycRecords.find(r=>String(r.id)===String(id));if(!r||!canSeeKycRecord(r))return;
    const modal=document.getElementById('visit-details-modal'),box=document.getElementById('visit-details-content');if(!modal||!box)return;
    document.getElementById('visit-details-title').textContent='KYC Picture';
    const token=++kycPhotoViewToken;modal.classList.remove('hidden');box.innerHTML='<div style="padding:20px;text-align:center">Loading picture...</div>';
    try{
        const photo=await getKycPhoto(id);if(token!==kycPhotoViewToken||modal.classList.contains('hidden'))return;
        box.replaceChildren();if(photo){const img=document.createElement('img');img.src=photo;img.className='detail-photo';img.alt='KYC Picture';img.decoding='async';box.appendChild(img);}else box.textContent='Picture not found.';
    }catch(e){if(token===kycPhotoViewToken)box.textContent='Picture could not load. Please try again.';}
}

document.addEventListener('click',e=>{const panel=document.getElementById('kyc-menu-panel');const parent=e.target.closest&&e.target.closest('#nav-kyc');if(panel&&!parent&&!e.target.closest('#kyc-menu-panel'))panel.classList.remove('open');});

// Central authoritative refresh. Realtime listeners remain the primary channel;
// this one-shot reconciliation fixes suspended mobile tabs and stale browser caches.
let liveRefreshPromise = null;
let lastLiveRefreshAt = 0;
let liveUpdateSignalRef = null;
let liveUpdateSignalReady = false;
// Native listener and REST fallback share the same signal signature. Only the
// changed data family is invalidated, never all private snapshots for each visit.
function handleDmsUpdateSignal(signal){
    if(!signal||!currentUser||!document.body?.classList.contains('app-logged-in'))return;
    const signature=[signal.type,signal.revision,signal.uploadId,signal.reportId,signal.recordId].map(v=>String(v||'')).join('|');
    if(!lastServerUpdateSignature){lastServerUpdateSignature=signature;return;}
    if(signature===lastServerUpdateSignature)return;
    lastServerUpdateSignature=signature;
    if(signal.type==='monthly-performance')return;
    if(['morning','assignment','uddokta_master','target'].includes(signal.type)){
        window.DmsTargets?.invalidate();
        if(document.getElementById('view-dashboard')?.classList.contains('active'))window.DmsTargets?.loadCached();
    }
    if(signal.type!=='target')db?.refreshScopedReads?.(signal.type);
}
function startLiveUpdateSignal(){
    if(!db||liveUpdateSignalRef)return;
    liveUpdateSignalRef=db.ref('dms_live_update_signal');
    liveUpdateSignalRef.on('value',snap=>{liveUpdateSignalReady=true;handleDmsUpdateSignal(snap.val());},err=>{liveUpdateSignalReady=false;console.warn('Live update signal error:',err);});
}
async function refreshAllLiveData(force=false){
    if(!db||!currentUser||!document.body?.classList.contains('app-logged-in'))return false;
    startMorningReportRealtime();startAfternoonReportRealtime();startKycRealtime();startLiveUpdateSignal();
    const generation=appSessionGeneration;
    if(liveRefreshPromise?.generation===generation)return liveRefreshPromise.promise;
    const now=Date.now();if(!force&&now-lastLiveRefreshAt<15000)return true;lastLiveRefreshAt=now;
    const job={generation,promise:null};
    job.promise=refreshVisiblePageDataFast(false).catch(e=>{console.warn('Visible data refresh failed:',e);return false;}).finally(()=>{if(liveRefreshPromise===job)liveRefreshPromise=null;});
    liveRefreshPromise=job;return job.promise;
}


/* ---- bundled inline script 4 ---- */
// Navigation safety: delegated click handling keeps every nav item usable from New Visit.
document.addEventListener('click', function(e){
    const item = e.target.closest && e.target.closest('#app-nav .nav-item');
    if(!item) return;
    const id = item.id || '';
    const map = {
        'nav-dashboard':'dashboard', 'nav-form':'form', 'nav-daily':'daily',
        'nav-settings':'change-pass', 'nav-notices':'notices', 'nav-admin':'admin', 'nav-device-approval':'device-approval'
    };
    const tab = map[id];
    if(!tab) return;
    e.preventDefault();
    e.stopPropagation();
    try { switchTab(tab); } catch(err) { console.error('Navigation error:', err); }
}, true);


/* ---- bundled inline script 5 ---- */
document.addEventListener('click',function(e){
    const panel=document.getElementById('visit-menu-panel');
    const wrap=e.target.closest && e.target.closest('.visit-menu-wrap');
    if(panel && !wrap) panel.classList.remove('open');
});


/* ---- bundled inline script 6 ---- */
document.addEventListener('DOMContentLoaded', function(){
    try { bindSafeLogoutButton(); } catch(e) { console.warn('Safe logout binding skipped:', e); }
    try { preventMobilePullToRefresh(); } catch(e) { console.warn('Pull refresh guard skipped:', e); }
}, {once:true});
if (document.readyState !== 'loading') {
    try { bindSafeLogoutButton(); } catch(e) {}
    try { preventMobilePullToRefresh(); } catch(e) {}
}


// Align native sticky report headers with the app bar during page scrolling.
(function(){
  let scheduled=false;
  function alignReportHeader(){
    scheduled=false;
    const wrap=document.querySelector('#view-morning-report.active .morning-table-wrap, #view-afternoon-report.active .morning-table-wrap');
    if(!wrap)return;
    const head=wrap.querySelector('thead');
    if(!head)return;
    const appBar=document.getElementById('app-header');
    const appBarBottom=Math.max(0,appBar?.getBoundingClientRect().bottom||0);
    const scrollportTop=wrap.getBoundingClientRect().top+wrap.clientTop;
    const maximum=Math.max(0,wrap.clientHeight-head.offsetHeight);
    const offset=Math.min(maximum,Math.max(0,appBarBottom-scrollportTop));
    const value=offset+'px';
    if(wrap.style.getPropertyValue('--report-sticky-top')!==value){
      wrap.style.setProperty('--report-sticky-top',value);
    }
  }
  function schedule(){
    if(scheduled)return;
    scheduled=true;
    requestAnimationFrame(alignReportHeader);
  }
  document.addEventListener('scroll',event=>{
    // The browser already handles scrolling within the report table itself.
    if(!event.target.classList?.contains('morning-table-wrap'))schedule();
  },{capture:true,passive:true});
  window.addEventListener('resize',schedule,{passive:true});
  document.addEventListener('DOMContentLoaded',()=>{
    const views=document.querySelectorAll('#view-morning-report,#view-afternoon-report');
    const visibility=new MutationObserver(schedule);
    const sizes=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
    for(const view of views){
      visibility.observe(view,{attributes:true,attributeFilter:['class','hidden']});
      const head=view.querySelector('thead');
      if(head&&sizes)sizes.observe(head);
    }
    const appBar=document.getElementById('app-header');
    if(appBar&&sizes)sizes.observe(appBar);
    schedule();
  },{once:true});
})();

// Native Android camera capture; web camera remains available as a fallback.
function compressNativeVisitPhoto(file){
    return new Promise((resolve,reject)=>{
        if(!file||!file.type.startsWith('image/'))return reject(new Error('Camera photo পাওয়া যায়নি।'));
        const url=URL.createObjectURL(file),img=new Image();
        img.onload=()=>{try{
            const scale=Math.min(1,480/img.naturalWidth,480/img.naturalHeight);
            const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
            canvas.getContext('2d',{alpha:false}).drawImage(img,0,0,canvas.width,canvas.height);
            let quality=.46,data=canvas.toDataURL('image/jpeg',quality);
            while(data.length>70000&&quality>.27){quality-=.06;data=canvas.toDataURL('image/jpeg',quality);}
            URL.revokeObjectURL(url);resolve(data);
        }catch(err){URL.revokeObjectURL(url);reject(err);}};
        img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Photo read করা যায়নি।'));};img.src=url;
    });
}
document.addEventListener('DOMContentLoaded',()=>{
    const visit=document.getElementById('visit-native-photo');
    if(visit)visit.addEventListener('change',async e=>{
        const file=e.target.files&&e.target.files[0];if(!file)return;
        try{
            capturedPhotoData=await compressNativeVisitPhoto(file);
            stopCamera();const video=document.getElementById('camera-video'),preview=document.getElementById('photo-preview');
            if(video)video.style.display='none';preview.src=capturedPhotoData;preview.style.display='block';
            document.getElementById('btn-capture')?.classList.add('hidden');document.getElementById('btn-recapture')?.classList.remove('hidden');
            updateVisitSubmitState();
        }catch(error){showAlert(error.message,'error');}finally{visit.value='';}
    });
    const kyc=document.getElementById('kyc-native-photo');
    if(kyc)kyc.addEventListener('change',async e=>{
        const file=e.target.files&&e.target.files[0];if(!file)return;
        try{
            const data=await fileToCompressedKycImage(file);
            stopKycShopCamera();kycPictureData=data;
            const preview=document.getElementById('kyc-picture-preview');preview.src=data;preview.style.display='block';
            document.getElementById('btn-kyc-camera-start')?.classList.add('hidden');document.getElementById('btn-kyc-camera-capture')?.classList.add('hidden');document.getElementById('btn-kyc-camera-retake')?.classList.remove('hidden');
        }catch(error){kycAlert(error.message,'error');}finally{kyc.value='';}
    });
},{once:true});

    
let loginSessionsData={},loginCurrentSessions={},loginHistoryData={},loginHistoryRef=null,loginLoadGeneration=0;
let kycStatusPage=1,kycStatusPageSize=25,kycFilterSignature='',kycPhotoViewToken=0;
const kycPhotoCache=new Map(),kycPhotoRequests=new Map();
function dhakaDateOf(ts){return ts?new Date(Number(ts)).toLocaleDateString('en-CA',{timeZone:'Asia/Dhaka'}):'';}
function loginDss(userId){
 const u=String(userId||'').toLowerCase();if(DSS_LOGIN_IDS[u])return DSS_LOGIN_IDS[u].toUpperCase();
 const wallet=normalizeScopeWallet(u);for(const [name,wallets] of dssDsoAssignmentIndex)if(wallets.has(wallet))return name;return '';
}
function kycDss(r){return resolveDssName(getDssNameForWallet(r.dsoWallet)||r.dssName||loginDss(r.submittedBy));}
function setupReportFilters(prefix){
 const role=getRoleInfo(),date=document.getElementById(prefix+'-filter-date');
 if(date&&date.dataset.owner!==String(currentUser)){date.value=prefix==='kyc'?'':getDhakaToday();date.dataset.owner=String(currentUser);if(prefix==='kyc'){const month=document.getElementById('kyc-filter-month');if(month)month.value='';kycStatusPage=1;kycStatusPageSize=25;}}
 let names=[...new Set([...Object.values(DSS_LOGIN_IDS).map(x=>x.toUpperCase()),...dssDsoAssignmentIndex.keys()])];
 let wallets=Array.from({length:47},(_,i)=>String(801+i));
 if(prefix==='kyc'){
  if(!['Admin','DM','DSS','DSO'].includes(role.role)){names=[];wallets=[];}
  if(role.role==='DSS'){names=[String(role.dssName).toUpperCase()];wallets=[...getAssignedDsoWalletsForDss(role.dssName)];}
  if(role.role==='DSO'){wallets=[normalizeScopeWallet(role.dsoWallet)];names=names.filter(n=>getAssignedDsoWalletsForDss(n).has(wallets[0]));}
 }
 for(const [kind,values] of [['dss',names],['dso',wallets]]){
  const el=document.getElementById(prefix+'-filter-'+kind);if(!el)continue;
  const old=el.value,opts='<option value="">All '+kind.toUpperCase()+'</option>'+values.sort().map(v=>'<option value="'+escapeMorningHtml(v)+'">'+escapeMorningHtml(v)+'</option>').join('');
  if(el.innerHTML!==opts){el.innerHTML=opts;if(values.includes(old))el.value=old;}
  if(prefix==='kyc'){
   const locked=(role.role==='DSO')||(role.role==='DSS'&&kind==='dss');
   el.disabled=locked;
   if(locked)el.value=values[0]||'';
  }
 }
 if(prefix==='kyc'){
  const dm=document.getElementById('kyc-filter-dm');
  if(dm){dm.disabled=role.role!=='Admin';dm.value=role.role==='Admin'?dm.value:'zahangir';}
 }

}
function loginTimestampLabel(timestamp,legacy){
 const n=Number(timestamp);
 return Number.isFinite(n)&&n>0?loginTimeText(n):String(legacy||'—');
}
function buildLoginInformationRows(history,current){
 const grouped={},seen=new Set();
 const eventKey=(u,d,r)=>String(r.loginEventId||u+'|'+d+'|'+r.loginAt);
 for(const [id,record]of Object.entries(history||{})){
  if(!record||typeof record!=='object'||!record.userId)continue;
  const u=String(record.userId),d=String(record.deviceId||''),r={...record,active:false};
  const live=current?.[u]?.[d];
  if(live&&eventKey(u,d,r)===eventKey(u,d,live)){
   r.active=live.active===true;r.lastSeen=live.lastSeen;r.lastActiveTime=live.lastActiveTime;
  }
  if(!grouped[u])grouped[u]={};grouped[u]['history:'+id]=r;seen.add(eventKey(u,d,r));
 }
 for(const [u,devices]of Object.entries(current||{}))for(const [d,record]of Object.entries(devices||{})){
  if(!record||typeof record!=='object'||seen.has(eventKey(u,d,record)))continue;
  if(!grouped[u])grouped[u]={};grouped[u]['device:'+d]={...record,userId:u,deviceId:d};
 }
 return grouped;
}
function renderLoginDay(){
 if(String(currentUser)!=='admin')return;
 renderAdminLoginInfo(buildLoginInformationRows(loginHistoryData,loginCurrentSessions));
}
async function getKycPhoto(id){
 if(kycPhotoCache.has(id))return kycPhotoCache.get(id);
 if(kycPhotoRequests.has(id))return kycPhotoRequests.get(id);
 const generation=appSessionGeneration;
 const task=firebaseRestReadFresh('new_uddokta_kyc_photos/'+id).then(photo=>{
 if(photo&&generation===appSessionGeneration){kycPhotoCache.set(id,photo);if(kycPhotoCache.size>30)kycPhotoCache.delete(kycPhotoCache.keys().next().value);}return photo;
 }).finally(()=>{if(kycPhotoRequests.get(id)===task)kycPhotoRequests.delete(id);});kycPhotoRequests.set(id,task);return task;
}


let appSessionGeneration=0;
function resolveDssName(value){
 const name=String(value||'').trim().toUpperCase().replace(/\s+/g,' ');
 const aliases={SOHAG:'MOHOSIN HOSSAIN SOHAG',ALAMIN:'MD. ALAMIN',IMRAN:'MD. IMRAN HOSSAIN',RUBEL:'MD. IMRAN HOSSAIN',SHOFIQ:'MD. SHOFIQ'};return aliases[name]||name;
}
function rescopeExcelReports(){
 if(!currentUser)return;
 if(fullMorningReport)applyMorningReportData(fullMorningReport,'latest data');
 if(fullAfternoonReport)applyAfternoonReportData(fullAfternoonReport,'latest data');
 if(window.renderPerformance&&document.getElementById('view-monthly-performance')?.classList.contains('active'))window.renderPerformance();
}
function resetSessionFilters(){
 for(const prefix of ['kyc','login']){
  const date=document.getElementById(prefix+'-filter-date');if(date){date.value='';delete date.dataset.owner;}
  for(const suffix of ['month','dss','dso','dm','status','search']){const input=document.getElementById(prefix+'-filter-'+suffix);if(input)input.value='';}
 }
 for(const id of ['filter-dss','filter-dso','filter-search','morning-report-dss','morning-report-dso','morning-report-search','afternoon-report-dss','afternoon-report-dso','afternoon-report-search']){const input=document.getElementById(id);if(input)input.value='';}
 kycStatusPage=1;kycStatusPageSize=25;kycFilterSignature='';
}
