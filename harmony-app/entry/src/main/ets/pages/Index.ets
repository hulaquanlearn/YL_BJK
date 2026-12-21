import { webview } from '@kit.ArkWeb';
import { notificationManager } from '@kit.NotificationKit';
import { pushService } from '@kit.PushKit';
import { common } from '@kit.AbilityKit';

const origin: string = 'https://czsdsg.cn';
@Entry
@Component
struct Index {
  controller: webview.WebviewController = new webview.WebviewController();
  @State error: boolean = false;
  @State status: string = '';
  @StorageProp('repairTokenChanged') changed: boolean = false;
  @StorageProp('repairInbox') @Watch('openOrders') inbox: number = 0;
  openOrders(): void {
    this.status = '有工单通知，点击查看';
  }
  async enable(): Promise<void> {
    try {
      const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
      if (!await notificationManager.isNotificationEnabled()) {
        await notificationManager.requestEnableNotification(context);
      }
      if (!await notificationManager.isNotificationEnabled()) {
        this.status = '请先允许系统通知';
        return;
      }
      const token: string = await pushService.getToken();
      if (!token) { this.status = '设备注册失败，请重试'; return; }
      const result = await this.controller.runJavaScript(
        "location.origin==='https://czsdsg.cn' && location.pathname==='/repair-orders' && typeof window.repairDeviceReady==='function' && (window.repairDeviceReady('harmony'," + JSON.stringify(token) + "),true)");
      this.status = result === 'true' ? '' : '请先登录并进入维修工单';
      if (result === 'true') AppStorage.setOrCreate('repairTokenChanged', false);
    } catch {
      this.status = '请检查通知权限、网络和推送服务配置';
    }
  }
  onBackPress(): boolean {
    try {
      if (this.controller.accessBackward()) { this.controller.backward(); return true; }
    } catch { return false; }
    return false;
  }
  build() {
    Column() {
      Row() {
        Button('维修工单').backgroundColor('#8c2030').onClick(() => { this.controller.loadUrl(origin + '/repair-orders'); this.status = ''; })
        Blank()
        Button(this.changed ? '更新通知绑定' : '开启工单通知').fontColor('#8c2030').backgroundColor('#fff1f3').onClick(() => { this.enable(); })
      }.width('100%').padding(10)
      if (this.status.length > 0) {
        Text(this.status).fontSize(14).padding(8).onClick(() => { this.controller.loadUrl(origin + '/repair-orders'); this.status = ''; })
      }
      if (this.error) {
        Button('重新连接').onClick(() => { this.error = false; this.controller.refresh(); })
      }
      Web({ src: origin + '/repair-orders', controller: this.controller })
        .layoutWeight(1).width('100%').javaScriptAccess(true).domStorageAccess(true)
        .onControllerAttached(() => {
          this.controller.setCustomUserAgent(this.controller.getUserAgent() + ' DigitalWorkbenchHarmony/1.0');
        })
        .fileAccess(false).mixedMode(MixedMode.None)
        .onLoadIntercept((event) => {
          const url: string = event.data.getRequestUrl();
          return event.data.isMainFrame() && !url.startsWith(origin + '/');
        })
        .onErrorReceive((event) => { if (event.request.isMainFrame()) this.error = true; })
        .onPageEnd(() => { this.error = false; })
    }.width('100%').height('100%').padding({top: 34, bottom: 22}).backgroundColor('#ffffff')
  }
}
