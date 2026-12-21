package cn.digitalworkbench.mobile;

import android.app.*;
import android.content.pm.PackageManager;
import android.os.Build;
import android.webkit.WebView;
import android.widget.Toast;
import com.huawei.hms.aaid.HmsInstanceId;
import com.huawei.hms.push.HmsMessageService;
import org.json.JSONObject;

/** The OS renders HMS notification messages even when the WebView is closed. */
public final class RepairPush extends HmsMessageService {
    static final int REQUEST = 6172;
    private static final String CHANNEL = "repair_orders_v1";

    @Override public void onNewToken(String token) {
        super.onNewToken(token);
        // Never persist the device token in shared preferences or logs.
        getSharedPreferences("repair-push",MODE_PRIVATE).edit().putBoolean("refresh",true).apply();
    }
    private static void message(Activity host,String text) {
        host.runOnUiThread(()->Toast.makeText(host,text,Toast.LENGTH_LONG).show());
    }
    static void enable(Activity host, WebView view, String origin) {
        if(view==null || !origin.equals("https://czsdsg.cn"))return;
        if(!"HUAWEI".equalsIgnoreCase(Build.MANUFACTURER)){
            message(host,"此通道仅适用于华为手机"); return;
        }
        if(Build.VERSION.SDK_INT>=33 && host.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                !=PackageManager.PERMISSION_GRANTED){
            host.requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},REQUEST); return;
        }
        NotificationManager manager=host.getSystemService(NotificationManager.class);
        NotificationChannel channel=new NotificationChannel(CHANNEL,"维修工单",NotificationManager.IMPORTANCE_HIGH);
        channel.enableVibration(true);
        manager.createNotificationChannel(channel);
        if(!manager.areNotificationsEnabled() || manager.getNotificationChannel(CHANNEL).getImportance()==NotificationManager.IMPORTANCE_NONE){
            message(host,"请在系统设置中允许维修工单通知");return;
        }
        new Thread(()->{
            try{
                String meta=host.getPackageManager().getApplicationInfo(host.getPackageName(),PackageManager.GET_META_DATA)
                        .metaData.getString("com.huawei.hms.client.appid","");
                String appId=meta.replace("appid=","");
                if(!appId.matches("[1-9][0-9]+")){message(host,"此安装包尚未配置华为应用 ID");return;}
                String value=HmsInstanceId.getInstance(host.getApplicationContext()).getToken(appId,"HCM");
                if(value==null||value.isEmpty()){message(host,"设备注册中，请稍后重试");return;}
                host.runOnUiThread(()->{
                    if(host.isDestroyed()||host.isFinishing()||view.getUrl()==null)return;
                    view.evaluateJavascript("if(location.origin==="+JSONObject.quote(origin)+
                        "&&location.pathname==='/repair-orders') window.repairDeviceReady?.('hms',"+JSONObject.quote(value)+")",null);
                });
            }catch(Exception e){message(host,"无法获取华为推送标识，请检查 HMS 和应用配置");}
        },"repair-hms").start();
    }
}
