// App entry — initialize IndexedDB
import { MaterialService } from './services/MaterialService';
MaterialService.init().then(() => {
    console.log('[RFQ] MaterialDB initialized');
}).catch(err => {
    console.error('[RFQ] MaterialDB init error:', err);
});
