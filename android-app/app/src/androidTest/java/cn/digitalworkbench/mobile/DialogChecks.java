package cn.digitalworkbench.mobile;

import android.app.AlertDialog;
import android.app.Instrumentation;
import android.content.Intent;
import android.graphics.Bitmap;
import android.os.Handler;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;
import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

/** Synthetic UI checks on a disposable emulator. No credentials or backend needed. */
final class DialogChecks {
    private final Instrumentation inst;
    private int checks;
    DialogChecks(Instrumentation inst) { this.inst=inst; }
    private void check(boolean ok) { if(!ok) throw new AssertionError("Dialog check "+checks); checks++; }
    private void capture(MainActivity screen, String name) throws Exception {
        inst.waitForIdleSync();
        Thread.sleep(400);
        Bitmap image=inst.getUiAutomation().takeScreenshot();
        try(FileOutputStream out=new FileOutputStream(new File(screen.getExternalFilesDir(null),name+".png"))){
            check(image!=null && image.compress(Bitmap.CompressFormat.PNG,100,out));
        } finally { if(image!=null) image.recycle(); }
    }
    int run() throws Exception {
        MainActivity screen=(MainActivity)inst.startActivitySync(new Intent(inst.getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        AtomicReference<AlertDialog> dialog=new AtomicReference<>();
        AtomicBoolean clicked=new AtomicBoolean(false),channelClick=new AtomicBoolean(false);
        try {
            java.lang.reflect.Field field=MainActivity.class.getDeclaredField("handler");
            field.setAccessible(true);
            Handler handler=(Handler)field.get(screen);
            inst.runOnMainSync(()->handler.removeCallbacksAndMessages(null));
            FilingChecks.dismissOfflineDialog(inst,screen);
            inst.runOnMainSync(()->{
                TextView background=new TextView(screen);
                background.setBackgroundColor(NativeHome.PAPER);
                screen.setContentView(background);
                DutyPanel panel=new DutyPanel(screen,RepairDutyService.Status.OFF);
                check(!panel.findViewWithTag("duty-mail").isClickable());
                check(!panel.findViewWithTag("duty-channels").isClickable());
                panel.setChannels(()->channelClick.set(true));
                panel.updateMail("未绑定",()->clicked.set(true));
                dialog.set(new AppDialog.Builder(screen).setTitle("工单通知").setView(panel)
                    .setNegativeButton("取消",null).setPositiveButton("开启后台提醒",null).show());
            });
            capture(screen,"duty");
            inst.runOnMainSync(()->{
                AlertDialog box=dialog.get();
                View root=box.getWindow().getDecorView();
                Button yes=box.getButton(AlertDialog.BUTTON_POSITIVE);
                check(yes.getHeight()>=44*screen.getResources().getDisplayMetrics().density);
                check(yes.getLayout().getEllipsisCount(0)==0);
                root.findViewWithTag("duty-mail").performClick();
                check(clicked.get());
                root.findViewWithTag("duty-channels").performClick();
                check(channelClick.get());
                box.getButton(AlertDialog.BUTTON_NEGATIVE).performClick();
                check(!box.isShowing());
                dialog.set(new AppDialog.Builder(screen).setTitle("退出当前账号？")
                    .setNegativeButton("取消",null).setPositiveButton("退出",null).show());
            });
            capture(screen,"logout");
            inst.runOnMainSync(()->{
                dialog.get().dismiss();
                dialog.set(AppInfo.showPrivacy(screen,true));
            });
            capture(screen,"privacy");
            inst.runOnMainSync(()->{
                dialog.get().dismiss();
                dialog.set(AppDialog.exporting(screen,()->clicked.set(false)));
                dialog.get().cancel();
            });
            inst.waitForIdleSync();
            check(!clicked.get());
            return checks;
        } finally {
            inst.runOnMainSync(()->{ if(dialog.get()!=null)dialog.get().dismiss();screen.finish(); });
        }
    }
}
