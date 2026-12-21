package cn.digitalworkbench.mobile;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

/** User-started on-call mode. The grant is scoped to generic repair alerts only. */
public final class RepairDutyService extends Service {
    static final String ORIGIN="https://czsdsg.cn", OPEN="cn.digitalworkbench.mobile.REPAIR_INBOX";
    private static final String DUTY="repair_duty_v1", ALERT="repair_dispatch_v1", TAG="repair-alert", STOP="repair.stop";
    private static final int SERVICE_ID=6041, ALERT_ID=6042;
    private static final Object LOCK=new Object();
    private static volatile RepairDutyService current;
    private final Handler main=new Handler(Looper.getMainLooper());
    private volatile HttpURLConnection request;
    private volatile boolean stopping;
    private Thread worker;
    enum Status {
        OFF("未开启"), BLOCKED("通知受限"), PAUSED("未运行"), CONNECTING("连接中"), ONLINE("已开启"), RETRYING("重连中");
        final String label;
        Status(String label){this.label=label;}
    }
    private volatile Status connection=Status.CONNECTING;
    static Status status(Context context,String account){
        String saved=owner(context);
        if(saved.isEmpty()||!saved.equals(account))return Status.OFF;
        if(!allowed(context))return Status.BLOCKED;
        RepairDutyService service=current;
        return service==null||service.stopping?Status.PAUSED:service.connection;
    }

    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("repair-duty",MODE_PRIVATE);}
    private static CredentialVault vault(Context c){return new CredentialVault(c,".repair-alerts");}
    static String owner(Context c){return prefs(c).getString("owner","");}
    static boolean active(){return current!=null&&!current.stopping;}
    static boolean allowed(Context c){
        if(Build.VERSION.SDK_INT>=33&&c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return false;
        NotificationManager n=c.getSystemService(NotificationManager.class);
        NotificationChannel channel=n.getNotificationChannel(ALERT);
        return n.areNotificationsEnabled()&&(channel==null||channel.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    }
    static void enable(Context c,String account,String access)throws Exception{
        if(!account.matches("[1-9][0-9]{0,19}")||!access.matches("[1-9][0-9]{0,19}\\.[A-Za-z0-9_-]{43}"))throw new IllegalArgumentException();
        synchronized(LOCK){
            vault(c).save(ORIGIN,account,access);
            prefs(c).edit().clear().putString("owner",account).apply();
        }
        resume(c);
    }
    static void resume(Context c){
        if(!active()&&!owner(c).isEmpty()&&allowed(c))c.startForegroundService(new Intent(c,RepairDutyService.class));
    }
    static void disable(Context c){
        synchronized(LOCK){
            if(current!=null)current.stopping=true;
            prefs(c).edit().clear().apply();
            try{vault(c).clear(ORIGIN);}catch(Exception ignored){}
            c.stopService(new Intent(c,RepairDutyService.class));
            c.getSystemService(NotificationManager.class).cancel(TAG,ALERT_ID);
        }
    }
    static void channels(Context c){
        NotificationManager n=c.getSystemService(NotificationManager.class);
        NotificationChannel duty=new NotificationChannel(DUTY,"工单值守状态",NotificationManager.IMPORTANCE_LOW);
        duty.setShowBadge(false);
        NotificationChannel alerts=new NotificationChannel(ALERT,"维修工单提醒",NotificationManager.IMPORTANCE_HIGH);
        alerts.enableVibration(true);
        alerts.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        n.createNotificationChannel(duty);
        n.createNotificationChannel(alerts);
    }
    private static PendingIntent openInbox(Context c){
        Intent intent=new Intent(c,MainActivity.class).setAction(OPEN)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c,ALERT_ID,intent,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
    }
    private Notification duty(String text){
        PendingIntent off=PendingIntent.getService(this,SERVICE_ID,new Intent(this,RepairDutyService.class).setAction(STOP),PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this,DUTY).setSmallIcon(R.drawable.ic_message_bell)
            .setContentTitle(text).setOngoing(true).setOnlyAlertOnce(true).setContentIntent(openInbox(this))
            .addAction(new Notification.Action.Builder((android.graphics.drawable.Icon)null,"关闭提醒",off).build()).build();
    }
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public int onStartCommand(Intent intent,int flags,int id){
        if(intent!=null&&STOP.equals(intent.getAction())){disable(this);stopSelf();return START_NOT_STICKY;}
        if(owner(this).isEmpty()||!allowed(this)){stopSelf();return START_NOT_STICKY;}
        if(worker!=null&&!stopping)return START_STICKY;
        channels(this);
        startForeground(SERVICE_ID,duty("正在连接工单通知"));
        connection=Status.CONNECTING;
        current=this;
        stopping=false;
        worker=new Thread(this::listen,"repair-alerts");
        worker.start();
        return START_STICKY;
    }
    @Override public void onDestroy(){
        stopping=true;
        if(current==this)current=null;
        if(worker!=null)worker.interrupt();
        HttpURLConnection connection=request;
        if(connection!=null)new Thread(connection::disconnect,"repair-disconnect").start();
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
    private void invalidate(){
        main.post(()->{if(current==this&&!stopping)disable(this);});
    }
    private void state(String title){
        main.post(()->{if(current==this&&!stopping&&allowed(this))getSystemService(NotificationManager.class).notify(SERVICE_ID,duty(title));});
    }
    private void listen(){
        JSONObject credential;
        synchronized(LOCK){credential=vault(this).read(ORIGIN);}
        if(credential==null||!owner(this).equals(credential.optString("username"))){invalidate();return;}
        String access=credential.optString("password"), cursor="";
        int delay=2;
        boolean online=false;
        while(!stopping){
            if(!allowed(this)){invalidate();return;}
            try{
                JSONObject data=poll(access,cursor);
                if(stopping)return;
                if(data==null){invalidate();return;}
                // A wakeup contains no user data. Reauthenticate before displaying anything.
                if(data.optBoolean("refresh")){cursor="";continue;}
                cursor=data.getString("cursor");
                JSONArray items=data.getJSONArray("alerts");
                main.post(()->{if(current==this&&!stopping&&allowed(this))show(this,items);});
                connection=Status.ONLINE;
                if(!online)state("工单通知已开启");
                online=true;delay=2;
            }catch(Exception unavailable){
                if(stopping)return;
                connection=Status.RETRYING;
                if(online||delay==2)state("工单通知正在重连");
                online=false;cursor="";
                try{Thread.sleep(delay*1000L);}catch(InterruptedException stopped){return;}
                delay=Math.min(60,delay*2);
            }
        }
    }
    private JSONObject poll(String access,String cursor)throws Exception{
        URL url=new URL(ORIGIN+"/api/repair-alerts"+(cursor.isEmpty()?"":"?cursor="+URLEncoder.encode(cursor,"UTF-8")));
        HttpURLConnection conn=(HttpURLConnection)url.openConnection();
        request=conn;
        try{
            conn.setUseCaches(false);conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(10000);conn.setReadTimeout(30000);
            conn.setRequestProperty("Authorization","Repair "+access);
            int status=conn.getResponseCode();
            if(status==401||status==403)return null;
            if(status!=200)throw new IOException();
            try(InputStream in=conn.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] block=new byte[2048];
                for(int n;(n=in.read(block))!=-1;){if(out.size()+n>32768)throw new IOException();out.write(block,0,n);}
                return new JSONObject(out.toString(StandardCharsets.UTF_8.name())).getJSONObject("data");
            }
        }finally{request=null;conn.disconnect();}
    }
    static void show(Context c,JSONArray items){
        NotificationManager n=c.getSystemService(NotificationManager.class);
        Set<String> last=prefs(c).getStringSet("seen",Collections.emptySet()),now=new HashSet<>();
        String title=null;
        for(int i=0;i<items.length();i++){
            JSONObject row=items.optJSONObject(i);
            if(row==null)continue;
            String kind=row.optString("kind"),label;
            switch(kind){
                case "assigned":label=row.optBoolean("urgent")?"紧急维修工单":"新维修工单";break;
                case "accepted":label="维修工单已接单";break;
                case "finished":label="维修工单已完成";break;
                case "overdue":label="维修工单仍有人未接单";break;
                default:continue;
            }
            String key=kind+":"+row.optString("id");
            now.add(key);
            if(!last.contains(key)&&(title==null||label.equals("紧急维修工单")))title=label;
        }
        if(now.equals(last))return;
        if(now.isEmpty()||title==null)n.cancel(TAG,ALERT_ID);
        else{
            Notification redacted=new Notification.Builder(c,ALERT).setSmallIcon(R.drawable.ic_message_bell)
                .setContentTitle("维修工单提醒").setContentText("解锁后查看消息").build();
            Notification alert=new Notification.Builder(c,ALERT).setSmallIcon(R.drawable.ic_message_bell)
                .setContentTitle(title).setContentText(now.size()>1?"共 "+now.size()+" 条工单提醒":"点击查看消息")
                .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(redacted)
                .setContentIntent(openInbox(c)).setAutoCancel(true).setCategory(Notification.CATEGORY_EVENT).build();
            if(allowed(c))n.notify(TAG,ALERT_ID,alert);
        }
        prefs(c).edit().putStringSet("seen",now).apply();
    }
}
