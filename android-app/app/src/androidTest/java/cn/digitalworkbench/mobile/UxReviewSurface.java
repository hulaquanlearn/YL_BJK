package cn.digitalworkbench.mobile;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Handler;
import android.widget.LinearLayout;
import android.widget.Toast;
import org.json.JSONObject;
import java.io.File;
import java.util.concurrent.atomic.AtomicReference;

/** Manual review of real native components, with synthetic identity and no business writes. */
final class UxReviewSurface {
 static int run(Instrumentation test, String marker) throws Exception {
  Activity screen=test.startActivitySync(new Intent(test.getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
  File done=new File(test.getTargetContext().getExternalFilesDir(null),marker);
  AtomicReference<NativeHome> home=new AtomicReference<>();
  JSONObject data=new JSONObject("{\"version\":1,\"page\":\"/portal\",\"accountId\":\"33\",\"name\":\"本地模拟维修员\",\"initial\":\"本\",\"role\":\"制曲车间维修人员（车间）\",\"roleCode\":\"viewer\",\"modules\":[{\"id\":\"work\",\"title\":\"工作管理\",\"description\":\"消防点检与维修记录\",\"path\":\"/professional-inspection\",\"enter\":\"进入工作管理\",\"icon\":\"Calendar\",\"links\":[{\"label\":\"维修工单\",\"path\":\"/repair-orders\",\"icon\":\"Tools\",\"disabled\":false,\"accessHint\":\"\"},{\"label\":\"专业点检\",\"path\":\"/professional-inspection\",\"icon\":\"CircleCheck\",\"disabled\":false,\"accessHint\":\"\"},{\"label\":\"维修记录\",\"path\":\"/maintenance-records\",\"icon\":\"Tools\",\"disabled\":false,\"accessHint\":\"\"},{\"label\":\"中控密码管理\",\"path\":\"/control-passwords\",\"icon\":\"Lock\",\"disabled\":false,\"accessHint\":\"\"},{\"label\":\"消防点检\",\"path\":\"/fire-inspection\",\"icon\":\"CircleCheck\",\"disabled\":true,\"accessHint\":\"限原粮车间及获授权账号。请联系管理员。\"}]},{\"id\":\"spare\",\"title\":\"备件管理\",\"description\":\"库存、出入库与现场定位\",\"path\":\"/inventory\",\"enter\":\"进入备件管理\",\"icon\":\"Box\",\"links\":[{\"label\":\"备件总览\",\"path\":\"/inventory\",\"icon\":\"Box\",\"disabled\":false,\"accessHint\":\"\"},{\"label\":\"出入库流水\",\"path\":\"/movements\",\"icon\":\"Switch\",\"disabled\":false,\"accessHint\":\"\"},{\"label\":\"补货清单\",\"path\":\"/replenishment\",\"icon\":\"ShoppingCartFull\",\"disabled\":false,\"accessHint\":\"\"},{\"label\":\"3D 库位\",\"path\":\"/warehouse-3d\",\"icon\":\"Location\",\"disabled\":false,\"accessHint\":\"\"},{\"label\":\"备件盘点\",\"path\":\"/inventory-count\",\"icon\":\"Camera\",\"disabled\":false,\"accessHint\":\"\"},{\"label\":\"盘点管理\",\"path\":\"/check\",\"icon\":\"DocumentChecked\",\"disabled\":false,\"accessHint\":\"\"},{\"label\":\"工具台账\",\"path\":\"/tool-ledger\",\"icon\":\"Tools\",\"disabled\":true,\"accessHint\":\"限系统管理员及原粮管理员、班长 / 工段长。请联系管理员。\"}]},{\"id\":\"engineering\",\"title\":\"智能工作中心\",\"description\":\"机器人程序、知识库与智能问询\",\"path\":\"/robot-program\",\"enter\":\"进入智能工作中心\",\"icon\":\"Reading\",\"links\":[{\"label\":\"ABB机器人程序智能分析\",\"path\":\"/robot-program\",\"icon\":\"DocumentChecked\",\"disabled\":false,\"accessHint\":\"\"},{\"label\":\"设备模型展示\",\"path\":\"/agv-vehicles\",\"icon\":\"View\",\"disabled\":false,\"accessHint\":\"\"},{\"label\":\"知识库\",\"path\":\"/knowledge\",\"icon\":\"Reading\",\"disabled\":false,\"accessHint\":\"\"},{\"label\":\"智能问询\",\"path\":\"/intelligent-inquiry\",\"icon\":\"ChatDotRound\",\"disabled\":false,\"accessHint\":\"\"}]}]}");
  try {
   test.runOnMainSync(()->{try{
    java.lang.reflect.Field handler=MainActivity.class.getDeclaredField("handler");handler.setAccessible(true);((Handler)handler.get(screen)).removeCallbacksAndMessages(null);
    java.lang.reflect.Field web=MainActivity.class.getDeclaredField("web");web.setAccessible(true);android.webkit.WebView browser=(android.webkit.WebView)web.get(screen);
    browser.setWebViewClient(new android.webkit.WebViewClient());
    browser.stopLoading();
    java.lang.reflect.Field error=MainActivity.class.getDeclaredField("connectionFailure");
    error.setAccessible(true);
    if(error.get(screen)!=null)((android.app.AlertDialog)error.get(screen)).dismiss();
    LinearLayout root=new LinearLayout(screen);root.setOrientation(LinearLayout.VERTICAL);root.setOnApplyWindowInsetsListener((v,insets)->{v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;});
    NativeHome.Session session=new NativeHome.Session();session.bind("isolated-ux-review");
    NativeHome view=new NativeHome(screen,data,new NativeHome.Actions(){public void navigate(String p,String t){Toast.makeText(screen,"本地原生布局审查："+t,Toast.LENGTH_SHORT).show();}public void logout(){}},session,0);home.set(view);
    java.util.function.IntConsumer[] select=new java.util.function.IntConsumer[1];select[0]=index->{view.select(index);if(root.getChildCount()>1)root.removeViewAt(1);root.addView(NativeHome.navigation(screen,index,3,select[0]));};root.addView(view,new LinearLayout.LayoutParams(-1,0,1));select[0].accept(0);screen.setContentView(root);
   }catch(Exception e){throw new RuntimeException(e);}});
   long end=System.currentTimeMillis()+300000;
   while(!done.exists()&&System.currentTimeMillis()<end)Thread.sleep(250);
   return 1;
  }finally{test.runOnMainSync(screen::finish);}
 }
}
