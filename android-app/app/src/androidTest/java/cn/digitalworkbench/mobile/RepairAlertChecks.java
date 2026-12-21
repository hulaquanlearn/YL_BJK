package cn.digitalworkbench.mobile;

import android.app.*;
import android.content.*;
import android.os.Handler;
import android.service.notification.StatusBarNotification;
import android.webkit.*;
import java.io.*;
import java.lang.reflect.Field;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import org.json.*;

/** Runs only in a disposable emulator with synthetic events. No server requests or mail. */
final class RepairAlertChecks {
    private final Instrumentation inst;
    private final Context ctx;
    private final NotificationManager manager;
    private final BlockingQueue<String> replies=new LinkedBlockingQueue<>();
    private volatile String step="idle";
    private int checks;
    private void shell(String command)throws Exception{
        try(InputStream stream=new android.os.ParcelFileDescriptor.AutoCloseInputStream(inst.getUiAutomation().executeShellCommand(command))){
            while(stream.read()!=-1){}
        }
    }
    private boolean tapAlert(){
        android.view.accessibility.AccessibilityNodeInfo root=inst.getUiAutomation().getRootInActiveWindow();
        if(root==null)return false;
        for(android.view.accessibility.AccessibilityNodeInfo item:root.findAccessibilityNodeInfosByText("紧急维修工单")){
            for(;item!=null;item=item.getParent())if(item.isClickable())return item.performAction(android.view.accessibility.AccessibilityNodeInfo.ACTION_CLICK);
        }
        return false;
    }
    RepairAlertChecks(Instrumentation i){
        inst=i;ctx=i.getTargetContext();manager=ctx.getSystemService(NotificationManager.class);
    }
    private Field field(String name)throws Exception{
        Field f=MainActivity.class.getDeclaredField(name);f.setAccessible(true);return f;
    }
    private void check(boolean condition){if(!condition)throw new AssertionError("check "+(checks+1));checks++;}
    private StatusBarNotification find(int id){
        for(StatusBarNotification item:manager.getActiveNotifications())if(item.getId()==id)return item;
        return null;
    }
    private void waitUntil(java.util.function.BooleanSupplier ok)throws Exception{
        for(int i=0;i<240&&!ok.getAsBoolean();i++)Thread.sleep(50);
        check(ok.getAsBoolean());
    }
    private void reply(String kind,int id){
        String row=kind.isEmpty()?"":"{\"kind\":\""+kind+"\",\"id\":\""+id+"\",\"urgent\":true}";
        replies.add("{\"success\":true,\"data\":{\"cursor\":\"test\",\"alerts\":["+row+"]}}");
    }
    int run()throws Exception{
        // URL handling is local to this test instrumentation process.
        URL.setURLStreamHandlerFactory(protocol->!"https".equals(protocol)?null:new URLStreamHandler(){
            @Override protected URLConnection openConnection(URL url){
                return new HttpURLConnection(url){
                    String result;
                    public void connect(){}
                    public void disconnect(){}
                    public boolean usingProxy(){return false;}
                    public int getResponseCode()throws IOException{
                        step="request";
                        if(!url.getPath().equals("/api/repair-alerts")||!url.getHost().equals("czsdsg.cn")
                            ||!"Repair 7.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa".equals(getRequestProperty("Authorization")))return 403;
                        step="connected";
                        try{result=replies.take();}catch(InterruptedException e){throw new IOException();}
                        return result.equals("revoked")?401:200;
                    }
                    public InputStream getInputStream(){return new ByteArrayInputStream(result.getBytes(StandardCharsets.UTF_8));}
                };
            }
        });
        Activity screen=inst.startActivitySync(new Intent(ctx,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        try{
            Handler handler=(Handler)field("handler").get(screen);
            WebView web=(WebView)field("web").get(screen);
            CountDownLatch loaded=new CountDownLatch(1);
            JSONObject catalog=new JSONObject("{\"accountId\":\"33\",\"inbox\":{\"canReadRepair\":true}}");
            inst.runOnMainSync(()->{
                handler.removeCallbacksAndMessages(null);
                web.stopLoading();
                web.setWebViewClient(new WebViewClient(){
                    @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                        String html="<html><script>window.localStorage.setItem('spare_parts_auth_token','fixture');window.fetch=async (url,opts)=>{if(url==='/api/auth/avatar'){if(opts.method==='PUT')window.pic=JSON.parse(opts.body).image;if(opts.method==='DELETE')window.pic='';return {ok:true,json:async()=>({success:true,image:window.pic||''})}}if(url==='/api/messages/events')return {ok:true,json:async()=>({data:{canMarkRepair:true}})};if(url==='/api/repair-orders/mail')return {ok:true,json:async()=>({data:{enabled:true,bound:true,backup:true}})};window.called=true;return {ok:true,json:async()=>({data:{owner:'33',access:'7.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'}})}};window.fixture=true;window.__WORKBENCH_MOBILE__={version:1,page:'/repair-qa',accountId:'33',modules:[]};window.__workbenchInbox={canReadRepair:true};window.__WORKBENCH_NAVIGATE__=async path=>{window.selected=path;return true};</script></html>";
                        return new WebResourceResponse("text/html","UTF-8",new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8)));
                    }
                    @Override public void onPageFinished(WebView view,String url){if(url.endsWith("/repair-qa"))loaded.countDown();}
                });
                web.loadUrl(RepairDutyService.ORIGIN+"/repair-qa");
            });
            check(loaded.await(12,TimeUnit.SECONDS));
            check(RepairDutyService.allowed(ctx));
            AtomicReference<Throwable> error=new AtomicReference<>();
            inst.runOnMainSync(()->{
                try{
                    handler.removeCallbacksAndMessages(null);
                    field("catalog").set(screen,catalog);
                    java.lang.reflect.Method show=MainActivity.class.getDeclaredMethod("showDutySettings");
                    show.setAccessible(true);show.invoke(screen);
                }catch(Throwable e){error.set(e);}
            });
            if(error.get()!=null)throw new AssertionError(error.get());
            step="avatar round trip";
            java.util.concurrent.atomic.AtomicReference<android.graphics.Bitmap> shown=new java.util.concurrent.atomic.AtomicReference<>();
            ProfileAvatar photo=new ProfileAvatar(screen,()->web,()->"33",shown::set);
            java.lang.reflect.Method send=ProfileAvatar.class.getDeclaredMethod("request",String.class,String.class,String.class);
            send.setAccessible(true);
            android.graphics.Bitmap square=android.graphics.Bitmap.createBitmap(320,320,android.graphics.Bitmap.Config.ARGB_8888);
            square.eraseColor(android.graphics.Color.BLUE);
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            square.compress(android.graphics.Bitmap.CompressFormat.JPEG,88,bytes);
            String payload=android.util.Base64.encodeToString(bytes.toByteArray(),android.util.Base64.NO_WRAP);
            for(String verb:new String[]{"PUT","GET","DELETE"}){
                if(!verb.equals("DELETE"))shown.set(null);
                inst.runOnMainSync(()->{try{send.invoke(photo,"33",verb,verb.equals("PUT")?payload:"");}catch(Exception e){error.set(e);}});
                waitUntil(()->verb.equals("DELETE")?shown.get()==null:shown.get()!=null);
                check(error.get()==null);
            }
            step="mail";
            AlertDialog dialog=(AlertDialog)field("dutyDialog").get(screen);
            waitUntil(()->{
                AtomicReference<Boolean> ok=new AtomicReference<>(false);
                inst.runOnMainSync(()->{
                    android.widget.TextView msg=dialog.getWindow().getDecorView().findViewWithTag("duty-mail-status");
                    ok.set(msg!=null&&msg.getText().toString().contains("工单备用")&&dialog.getWindow().getDecorView().findViewWithTag("duty-mail").isClickable());
                });
                return ok.get();
            });
            inst.runOnMainSync(()->{
                try{
                    dialog.dismiss();
                    java.lang.reflect.Method method=MainActivity.class.getDeclaredMethod("enableDuty");
                    if(!RepairDutyService.ORIGIN.equals(field("origin").get(screen)))throw new AssertionError("origin");
                    method.setAccessible(true);method.invoke(screen);
                    if(String.valueOf(field("dutyRequest").get(screen)).isEmpty())throw new AssertionError("preconditions");
                }catch(Throwable e){error.set(e);}
            });
            if(error.get()!=null)throw new AssertionError("enable "+error.get().getMessage());
            try{waitUntil(()->RepairDutyService.active()&&find(6041)!=null);}
            catch(AssertionError timeout){
                AtomicReference<String> stat=new AtomicReference<>();
                CountDownLatch read=new CountDownLatch(1);
                inst.runOnMainSync(()->web.evaluateJavascript("[location.origin==='https://czsdsg.cn',!!window.called,!!window.fixture,!!window.localStorage]",result->{stat.set(result);read.countDown();}));
                read.await(2,TimeUnit.SECONDS);
                throw new AssertionError(step+" enabled="+!RepairDutyService.owner(ctx).isEmpty()+" active="+RepairDutyService.active()+" grantPending="+!String.valueOf(field("dutyRequest").get(screen)).isEmpty()+" js="+stat.get());
            }
            check("33".equals(RepairDutyService.owner(ctx)));
            check(RepairDutyService.status(ctx,"34")==RepairDutyService.Status.OFF);
            check(RepairDutyService.status(ctx,"33")!=RepairDutyService.Status.OFF);
            check(!ctx.getSharedPreferences(CredentialVault.PREFERENCES+".repair-alerts",0).getAll().toString().contains("aaaaaaaaaaaaaaaaaaaa"));
            check(manager.getNotificationChannel("repair_dispatch_v1").getImportance()==NotificationManager.IMPORTANCE_HIGH);
            inst.runOnMainSync(()->screen.moveTaskToBack(true));
            Thread.sleep(500);
            shell("input keyevent KEYCODE_SLEEP");
            android.os.PowerManager power=ctx.getSystemService(android.os.PowerManager.class);
            waitUntil(()->!power.isInteractive());
            reply("assigned",1);
            waitUntil(()->find(6042)!=null);
            Notification n=find(6042).getNotification();
            check(n.contentIntent!=null&&n.visibility==Notification.VISIBILITY_PRIVATE&&n.publicVersion!=null);
            check("紧急维修工单".equals(n.extras.getString(Notification.EXTRA_TITLE)));
            check("维修工单提醒".equals(n.publicVersion.extras.getString(Notification.EXTRA_TITLE)));
            check(!power.isInteractive());
            shell("input keyevent KEYCODE_WAKEUP");
            waitUntil(power::isInteractive);
            shell("wm dismiss-keyguard");
            long when=find(6042).getPostTime();
            reply("assigned",1);Thread.sleep(600);
            check(find(6042).getPostTime()==when);
            Thread.sleep(900);
            shell("cmd statusbar expand-notifications");
            Thread.sleep(900);
            if(!tapAlert()){
                // The API 35 test image can omit SystemUI nodes from the instrumentation tree.
                android.util.DisplayMetrics metrics=ctx.getResources().getDisplayMetrics();
                check(metrics.widthPixels==1080&&metrics.heightPixels>=2200);
                shell("input tap 335 650");
            }
            waitUntil(()->!screen.isDestroyed()&&!screen.isFinishing()&&screen.hasWindowFocus());
            AtomicReference<String> route=new AtomicReference<>();
            for(int i=0;i<40&&!"true".equals(route.get());i++){
                inst.runOnMainSync(()->web.evaluateJavascript("window.selected==='/messages'",route::set));
                Thread.sleep(150);
            }
            check("true".equals(route.get()));
            reply("",0);waitUntil(()->find(6042)==null);
            reply("accepted",2);waitUntil(()->find(6042)!=null);
            check("维修工单已接单".equals(find(6042).getNotification().extras.getString(Notification.EXTRA_TITLE)));
            replies.add("revoked");
            waitUntil(()->!RepairDutyService.active()&&find(6041)==null&&find(6042)==null);
            check(RepairDutyService.owner(ctx).isEmpty());
            return checks;
        }finally{
            shell("input keyevent KEYCODE_WAKEUP");shell("wm dismiss-keyguard");shell("cmd statusbar collapse");
            inst.runOnMainSync(()->{RepairDutyService.disable(ctx);screen.finish();});
        }
    }
}
