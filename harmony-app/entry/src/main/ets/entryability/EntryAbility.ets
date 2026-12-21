import { UIAbility } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { pushService } from '@kit.PushKit';
export default class EntryAbility extends UIAbility {
  onCreate(): void {
    if (canIUse('SystemCapability.Push.PushService') && typeof pushService.on === 'function') {
      try {
        pushService.on('tokenUpdate', this, () => { AppStorage.setOrCreate('repairTokenChanged', true); });
      } catch { /* On earlier systems getToken runs when the user requests binding. */ }
    }
  }
  onWindowStageCreate(stage: window.WindowStage): void {
    try { stage.loadContent('pages/Index'); } catch { console.error('工单入口加载失败'); }
  }
  onNewWant(): void {
    AppStorage.setOrCreate('repairInbox', Date.now());
  }
}
