package cn.digitalworkbench.mobile;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.util.Base64;
import android.view.View;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.util.UUID;
import java.util.function.*;
import org.json.JSONObject;

/** Reads only the user's selection. The image stays on this device until confirmation. */
final class ProfileAvatar {
    static final int PICK=6281;
    private final Activity host;
    private final Supplier<WebView> browser;
    private final Supplier<String> owner;
    private final Consumer<Bitmap> render;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private int generation;
    private String selection="",cachedOwner="";
    private Bitmap cached;
    private boolean saving;
    private AlertDialog dialog;

    ProfileAvatar(Activity host,Supplier<WebView> browser,Supplier<String> owner,Consumer<Bitmap> render){
        this.host=host;this.browser=browser;this.owner=owner;this.render=render;
    }
    private boolean current(String user){
        return !user.isEmpty()&&user.equals(owner.get())&&!host.isDestroyed()&&!host.isFinishing();
    }
    private void message(String text){Toast.makeText(host,text,Toast.LENGTH_SHORT).show();}
    void clear(){
        generation++;saving=false;selection=cachedOwner="";cached=null;
        if(dialog!=null)dialog.dismiss();
    }
    void load(){
        String user=owner.get();
        if(!current(user))return;
        if(!user.equals(cachedOwner)){clear();cachedOwner=user;}
        render.accept(cached);
        if(!saving)request(user,"GET","");
    }
    void choose(){
        String user=owner.get();
        if(!current(user)||saving)return;
        String[] items=cached==null?new String[]{"从相册选择"}:new String[]{"从相册选择","恢复默认头像"};
        dialog=new AppDialog.Builder(host).setTitle("更换头像").setItems(items,(d,i)->{
            if(!current(user))return;
            if(i==1){
                dialog=new AppDialog.Builder(host).setTitle("恢复默认头像？").setMessage("将移除当前照片，改用姓名首字。")
                    .setNegativeButton("取消",null).setPositiveButton("恢复",(x,y)->request(user,"DELETE","")).show();
                return;
            }
            selection=user;
            Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
            try{host.startActivityForResult(pick,PICK);}
            catch(ActivityNotFoundException missing){selection="";message("未找到系统照片选择器");}
        }).setNegativeButton("取消",null).show();
    }
    boolean result(int code,int result,Intent data){
        if(code!=PICK)return false;
        String user=selection;selection="";
        if(result!=Activity.RESULT_OK||data==null||data.getData()==null||!current(user))return true;
        Uri uri=data.getData();
        if(!"content".equals(uri.getScheme())){message("请选择本机照片");return true;}
        new Thread(()->{
            try{
                Bitmap square=read(host.getContentResolver(),uri);
                ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                if(!square.compress(Bitmap.CompressFormat.JPEG,88,bytes))throw new IOException();
                String image=Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP);
                ui.post(()->{if(current(user))preview(user,square,image);});
            }catch(Exception bad){ui.post(()->{if(current(user))message("照片无法读取，请重新选择");});}
        },"avatar-preview").start();
        return true;
    }
    static Bitmap read(ContentResolver resolver,Uri uri)throws IOException{
        BitmapFactory.Options opts=new BitmapFactory.Options();
        opts.inJustDecodeBounds=true;
        try(InputStream in=resolver.openInputStream(uri)){BitmapFactory.decodeStream(in,null,opts);}
        int max=Math.max(opts.outWidth,opts.outHeight);
        if(max<1||max>65535)throw new IOException();
        opts.inJustDecodeBounds=false;
        opts.inSampleSize=1;
        while(max/opts.inSampleSize>1600)opts.inSampleSize*=2;
        int orientation=1;
        try(InputStream in=resolver.openInputStream(uri)){
            orientation=new android.media.ExifInterface(in).getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION,1);
        }catch(IOException ignored){}
        Bitmap photo;
        try(InputStream in=resolver.openInputStream(uri)){photo=BitmapFactory.decodeStream(in,null,opts);}
        if(photo==null)throw new IOException();
        return crop(photo,orientation);
    }
    static Bitmap crop(Bitmap photo,int orientation){
        Bitmap output=Bitmap.createBitmap(320,320,Bitmap.Config.ARGB_8888);
        Canvas canvas=new Canvas(output);canvas.drawColor(Color.WHITE);canvas.translate(160,160);
        if(orientation==2||orientation==4||orientation==5||orientation==7)canvas.scale(-1,1);
        canvas.rotate(switch(orientation){case 3,4->180;case 5,6->90;case 7,8->-90;default->0;});
        float scale=320f/Math.min(photo.getWidth(),photo.getHeight());
        canvas.scale(scale,scale);
        canvas.drawBitmap(photo,-photo.getWidth()/2f,-photo.getHeight()/2f,new Paint(Paint.FILTER_BITMAP_FLAG));
        return output;
    }
    private void preview(String user,Bitmap square,String image){
        ImageView view=new ImageView(host);
        view.setImageBitmap(square);
        int side=Math.round(184*host.getResources().getDisplayMetrics().density);
        android.graphics.drawable.GradientDrawable mask=new android.graphics.drawable.GradientDrawable();
        mask.setShape(android.graphics.drawable.GradientDrawable.OVAL);mask.setColor(Color.WHITE);
        view.setBackground(mask);view.setClipToOutline(true);
        FrameLayout frame=new FrameLayout(host);
        frame.addView(view,new FrameLayout.LayoutParams(side,side,android.view.Gravity.CENTER));
        dialog=new AppDialog.Builder(host).setTitle("头像预览").setView(frame)
            .setNegativeButton("取消",null).setPositiveButton("保存",(d,i)->request(user,"PUT",image)).show();
    }
    private void request(String user,String method,String image){
        WebView web=browser.get();
        if(!current(user)||web==null||saving)return;
        saving=!"GET".equals(method);
        int seq=++generation;
        String id=UUID.randomUUID().toString();
        WebMessagePort[] ports=web.createWebMessageChannel();
        Runnable fail=()->{
            ports[0].close();
            if(seq!=generation)return;
            generation++;
            if(saving&&current(user))message("头像未能保存，请稍后重试");
            saving=false;
        };
        ui.postDelayed(fail,20000);
        ports[0].setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
            @Override public void onMessage(WebMessagePort port,WebMessage result){
                ui.removeCallbacks(fail);port.close();
                if(seq!=generation)return;
                if(!current(user)){saving=false;return;}
                String value=result.getData();
                if(value==null||value.length()>400000||"error".equals(value)){fail.run();return;}
                Bitmap bitmap=null;
                if(!value.isEmpty()){
                    try{
                        byte[] bytes=Base64.decode(value,Base64.NO_WRAP);
                        BitmapFactory.Options options=new BitmapFactory.Options();options.inJustDecodeBounds=true;
                        BitmapFactory.decodeByteArray(bytes,0,bytes.length,options);
                        if(options.outWidth==320&&options.outHeight==320)bitmap=BitmapFactory.decodeByteArray(bytes,0,bytes.length);
                    }catch(IllegalArgumentException ignored){}
                    if(bitmap==null){fail.run();return;}
                }
                cachedOwner=user;cached=bitmap;render.accept(bitmap);
                if(saving)message(bitmap==null?"已恢复默认头像":"头像已更新");
                saving=false;
            }
        });
        String script="""
            (()=>{
              const account=()=>String(window.__WORKBENCH_MOBILE__?.accountId||'');
              if(location.origin!=='https://czsdsg.cn'||account()!==%USER%)return false;
              const handler=async e=>{
                if(!e.ports[0]||typeof e.data!=='string'||!e.data.startsWith('%ID%:'))return;
                removeEventListener('message',handler);
                const port=e.ports[0], token=localStorage.getItem('spare_parts_auth_token');
                const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),18000);
                try{
                  if(!token||account()!==%USER%)throw Error();
                  const method='%METHOD%';
                  const r=await fetch('/api/auth/avatar',{method,cache:'no-store',redirect:'error',signal:ctrl.signal,
                    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
                    body:method==='PUT'?JSON.stringify({image:e.data.slice(37)}):undefined});
                  if(!r.ok)throw Error();
                  const data=await r.json();
                  if(!data.success||typeof data.image!=='string'||token!==localStorage.getItem('spare_parts_auth_token')||account()!==%USER%)throw Error();
                  port.postMessage(data.image);
                }catch{port.postMessage('error')}finally{clearTimeout(timer);port.close()}
              };
              addEventListener('message',handler);
              setTimeout(()=>removeEventListener('message',handler),20000);
              return true;
            })()
            """.replace("%USER%",JSONObject.quote(user)).replace("%ID%",id).replace("%METHOD%",method);
        web.evaluateJavascript(script,ok->{
            if(seq==generation&&current(user)&&"true".equals(ok))
                web.postWebMessage(new WebMessage(id+":"+image,new WebMessagePort[]{ports[1]}),Uri.parse(RepairDutyService.ORIGIN));
            else{ui.removeCallbacks(fail);fail.run();}
        });
    }
}
