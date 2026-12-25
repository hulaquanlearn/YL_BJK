package cn.digitalworkbench.mobile;

import android.content.Context;
import android.graphics.*;
import android.graphics.drawable.*;
import android.net.Uri;
import android.view.*;
import android.widget.*;
import org.json.*;
import java.util.*;
import java.util.function.IntConsumer;

/** Compact native workspace; business entries always come from the signed-in catalog. */
@android.annotation.SuppressLint("ViewConstructor")
final class NativeHome extends LinearLayout {
    interface Actions { void navigate(String path,String title); void logout(); default void updates() {} default void repairAlerts() {} default void avatar() {} default void loadAvatar() {} default void tab(int index) {} }
    static final int INK=0xff233044,MUTED=0xff596a81,RED=0xffaa3147,PAPER=0xfff4f6f9;
    static final int MESSAGES=6;
    static final String[] TABS={"工作台","备件","工程","工作","我的","常用","消息"};
    static final String PLATFORM_USAGE="/account?tab=usage", ACCOUNT_MANAGEMENT="/account?tab=users";
    static final class Session {
        String scope="";
        void bind(String key){if(!scope.equals(key)){clear();scope=key;}}
        void clear(){scope="";}
    }
    private final Actions actions;
    private final JSONObject snapshot;
    private final NativeFavorites favorites;
    private android.app.AlertDialog favoriteDialog, accessDialog;
    private ScrollView scroll;
    private int tab;
    NativeHome(Context c,JSONObject data,Actions a){this(c,data,a,new Session(),0);}
    NativeHome(Context c,JSONObject data,Actions a,Session session,int selected){
        super(c);snapshot=data;actions=a;favorites=new NativeFavorites(c,session.scope,data);setOrientation(VERTICAL);setBackgroundColor(PAPER);select(selected);
    }
    private int dp(float n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private GradientDrawable surface(int color,int radius){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(radius));return d;}
    private TextView text(String value,int size,int color,boolean bold){TextView t=new TextView(getContext());t.setText(value);t.setTextSize(size);t.setTextColor(color);if(bold)t.setTypeface(null,Typeface.BOLD);return t;}
    private void touch(View view,int color,int radius,Runnable action){view.setBackground(new RippleDrawable(android.content.res.ColorStateList.valueOf(0x12000000),surface(color,radius),null));view.setOnClickListener(v->action.run());view.setClickable(true);view.setFocusable(true);}
    private LinearLayout column(){LinearLayout l=new LinearLayout(getContext());l.setOrientation(VERTICAL);return l;}
    private LinearLayout row(){LinearLayout l=new LinearLayout(getContext());l.setGravity(Gravity.CENTER_VERTICAL);return l;}
    private void gap(LinearLayout parent,int height){parent.addView(new View(getContext()),new LayoutParams(1,dp(height)));}
    private JSONArray modules(){JSONArray a=snapshot.optJSONArray("modules");return a==null?new JSONArray():a;}
    static int moduleTab(JSONObject module){String id=module.optString("id"),p=module.optString("path");if("spare".equals(id)||"/inventory".equals(p))return 1;if("knowledge".equals(id)||"engineering".equals(id)||"/robot-program".equals(p)||"/knowledge".equals(p))return 2;if("work".equals(id)||"/fire-inspection".equals(p))return 3;if("account".equals(id)||"/account".equals(p))return 4;return 0;}
    static String unreadLabel(int unread){return unread>99?"99+":String.valueOf(unread);}
    static LinearLayout navigation(Context c,int selected,int unread,IntConsumer action){
        LinearLayout nav=new LinearLayout(c);nav.setGravity(Gravity.CENTER_VERTICAL);nav.setBackgroundColor(Color.WHITE);float density=c.getResources().getDisplayMetrics().density;
        nav.setPadding(Math.round(12*density),Math.round(6*density),Math.round(12*density),Math.round(5*density));
        nav.setElevation(5*density);
        for(int index:new int[]{MESSAGES,0,5,4}){
            boolean active=selected==index;int color=active?RED:MUTED;
            LinearLayout item=new LinearLayout(c);item.setOrientation(VERTICAL);item.setGravity(Gravity.CENTER);item.setMinimumHeight(Math.round(54*density));
            FrameLayout badge=new FrameLayout(c);
            GradientDrawable tint=new GradientDrawable();tint.setColor(active?0xfff9e9ee:Color.TRANSPARENT);tint.setCornerRadius(14*density);badge.setBackground(tint);
            String icon=index==MESSAGES?"bell":index==4?"person":index==5?"star":"grid";
            badge.addView(NativeIcons.view(c,icon,color),new FrameLayout.LayoutParams(Math.round(23*density),Math.round(23*density),Gravity.CENTER));
            String description=TABS[index];
            if(index==MESSAGES && unread>0){
                TextView count=new TextView(c);
                count.setText(unreadLabel(unread));count.setTextColor(Color.WHITE);count.setTextSize(10);
                count.setGravity(Gravity.CENTER);count.setSingleLine();count.setIncludeFontPadding(false);
                count.setMinWidth(Math.round(17*density));count.setMinHeight(Math.round(17*density));
                count.setPadding(Math.round(4*density),0,Math.round(4*density),0);
                GradientDrawable dot=new GradientDrawable();dot.setColor(RED);dot.setCornerRadius(12*density);count.setBackground(dot);
                count.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
                badge.addView(count,new FrameLayout.LayoutParams(-2,-2,Gravity.TOP|Gravity.END));
                description+="，"+unread+" 条未读";
            }
            item.addView(badge,new LayoutParams(Math.round(58*density),Math.round(32*density)));
            TextView label=new TextView(c);label.setText(TABS[index]);label.setTextSize(11);label.setTextColor(color);label.setGravity(Gravity.CENTER);label.setPadding(0,Math.round(3*density),0,0);if(active)label.setTypeface(null,Typeface.BOLD);item.addView(label);
            item.setBackground(new RippleDrawable(android.content.res.ColorStateList.valueOf(0x12b91f35),new android.graphics.drawable.ColorDrawable(Color.WHITE),null));
            item.setOnClickListener(v->action.accept(index));item.setFocusable(true);item.setSelected(active);item.setContentDescription(description+(active?"，当前页面":""));nav.addView(item,new LayoutParams(0,-2,1));
        }
        return nav;
    }
    void select(int index){
        dutyBadge=null;shownStatus=null;
        tab=index==4?4:index==5?5:0;removeAllViews();actions.tab(tab);
        scroll=new ScrollView(getContext());scroll.setFillViewport(true);scroll.setClipToPadding(false);LinearLayout body=column();body.setPadding(dp(18),dp(22),dp(18),dp(24));scroll.addView(body);addView(scroll,new LayoutParams(-1,-1));
        if(tab==4)profile(body);else if(tab==5)shortcuts(body);else dashboard(body);
    }
    /** Workspace scroll position before entering a business page. */
    int currentScroll(){return scroll!=null?scroll.getScrollY():0;}
    void restoreScroll(int y){if(scroll!=null&&y>0)scroll.post(()->scroll.scrollTo(0,y));}
    int selectedTab(){return tab;}
    private static boolean validPath(String value){return value.startsWith("/")&&!value.startsWith("//")&&!value.contains("\\")&&!value.contains("\n")&&!value.contains("\r");}
    static List<JSONObject> entries(JSONObject module){
        LinkedHashMap<String,JSONObject> out=new LinkedHashMap<>();JSONArray links=module.optJSONArray("links");
        if(links!=null)for(int i=0;i<links.length();i++){
            JSONObject link=links.optJSONObject(i);if(link==null)continue;
            String path=link.optString("path");
            if(validPath(path)&&(!out.containsKey(path)||link.optBoolean("disabled")))out.put(path,link);
        }
        String primary=module.optString("path");
        if((links==null||links.length()==0)&&validPath(primary)&&!"/portal".equals(primary))try{
            out.put(primary,new JSONObject().put("path",primary).put("label",module.optString("enter",module.optString("title")))
                .put("disabled",module.optBoolean("disabled")).put("accessHint",module.optString("accessHint")));
        }catch(JSONException ignored){}
        out.entrySet().removeIf(entry->"/account".equals(Uri.parse(entry.getKey()).getPath()));
        return new ArrayList<>(out.values());
    }
    static boolean isAdministrator(JSONObject data){
        return data!=null&&"admin".equals(data.optString("roleCode"));
    }
    static JSONObject entryForRoute(JSONObject data,String route){
        if(data==null||route==null)return null;
        JSONArray modules=data.optJSONArray("modules");if(modules==null)return null;
        JSONObject granted=null;
        for(int index=0;index<modules.length();index++){
            JSONObject module=modules.optJSONObject(index);if(module==null)continue;
            for(JSONObject entry:entries(module)){
                if(!route.equals(Uri.parse(entry.optString("path")).getPath()))continue;
                if(entry.optBoolean("disabled"))return entry;
                granted=entry;
            }
        }
        return granted;
    }
    static String accessHint(JSONObject data,Uri destination){
        String route=destination.getPath();
        if("/account".equals(route)){
            String tab=destination.getQueryParameter("tab");
            if("usage".equals(tab)||"users".equals(tab))return isAdministrator(data)?null:"仅系统管理员可使用。";
            if("records".equals(tab)||"storage".equals(tab))return "请在网页端使用此功能。";
        }
        if(("/users".equals(route)||"/ai-call-logs".equals(route))&&!isAdministrator(data))return "仅系统管理员可使用。";
        if("/work-storage".equals(route))return "请在网页端使用此功能。";
        JSONObject entry=entryForRoute(data,route);
        if(entry==null||!entry.optBoolean("disabled"))return null;
        String detail=entry.optString("accessHint").trim();
        return detail.isEmpty()?"当前账号未获得此功能的使用权限。":detail;
    }
    private void showAccessHint(String title,String hint){
        if(accessDialog!=null&&accessDialog.isShowing())return;
        accessDialog=new AppDialog.Builder(getContext()).setTitle(title).setMessage(hint)
            .setPositiveButton("知道了",null).create();
        accessDialog.setOnDismissListener(dialog->accessDialog=null);
        accessDialog.show();
    }
    private void dashboard(LinearLayout body){

        int total=0;
        for(int i=0;i<modules().length();i++){
            JSONObject module=modules().optJSONObject(i);if(module==null||moduleTab(module)==4)continue;List<JSONObject> links=entries(module);if(links.isEmpty())continue;total+=links.size();
            TextView group=text(module.optString("title").replace("管理中心","管理"),16,INK,true);body.addView(group);gap(body,12);
            addGrid(body,links);gap(body,24);
        }
        if(total==0)body.addView(text("当前账号尚未开通业务功能",14,MUTED,false));
    }
    private void addGrid(LinearLayout body,List<JSONObject> links){
        int minHeight=dp(Math.round(84+28*getResources().getConfiguration().fontScale));
        LinearLayout grid=column();
        grid.setPadding(dp(4),dp(6),dp(4),dp(6));
        grid.setBackground(surface(Color.WHITE,18));
        for(int start=0;start<links.size();start+=3){
            LinearLayout line=row();
            line.setGravity(Gravity.TOP);
            line.setMinimumHeight(minHeight);
            grid.addView(line,new LayoutParams(-1,-2));
            for(int index=start;index<start+3;index++){
                View cell=index<links.size()?tile(links.get(index)):new View(getContext());
                line.addView(cell,new LayoutParams(0,-2,1));
            }
        }
        body.addView(grid);
    }
    private View tile(JSONObject entry){
        String p=entry.optString("path"),label=entry.optString("label"),hint=accessHint(snapshot,Uri.parse(p));
        LinearLayout item=column();
        item.setGravity(Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        item.setPadding(dp(5),dp(17),dp(5),dp(10));
        int color=hint==null?featureColor(p):MUTED;android.widget.FrameLayout badge=new android.widget.FrameLayout(getContext());badge.setBackground(surface((color&0x00ffffff)|0x12000000,14));badge.addView(NativeIcons.view(getContext(),NativeIcons.forPath(p),color),new android.widget.FrameLayout.LayoutParams(dp(25),dp(25),Gravity.CENTER));item.addView(badge,new LayoutParams(dp(46),dp(46)));gap(item,9);TextView name=text(label,12,hint==null?INK:MUTED,false);name.setGravity(Gravity.CENTER);name.setBreakStrategy(android.graphics.text.LineBreaker.BREAK_STRATEGY_BALANCED);name.setMaxLines(2);name.setEllipsize(android.text.TextUtils.TruncateAt.END);item.addView(name,new LayoutParams(-1,-2));item.setContentDescription(label+(hint==null?"":"，权限受限"));
        touch(item,Color.WHITE,14,()->{if(hint==null)actions.navigate(p,label);else showAccessHint(label,hint);});return item;
    }
    private int featureColor(String p){if(p.contains("agv"))return 0xffa46e27;if(p.contains("fire"))return 0xffb14d57;if(p.contains("robot")||p.contains("knowledge"))return 0xff79659e;return 0xff527ca6;}
    private TextView avatarInitial;
    private ImageView avatarPhoto;
    void displayAvatar(android.graphics.Bitmap image){
        if(tab!=4||avatarPhoto==null)return;
        avatarPhoto.setImageBitmap(image);
        avatarPhoto.setVisibility(image==null?GONE:VISIBLE);
        avatarInitial.setVisibility(image==null?VISIBLE:GONE);
    }

    private TextView dutyBadge;
    private RepairDutyService.Status shownStatus;

    private void arrow(LinearLayout line) {
        line.addView(NativeIcons.view(getContext(),"arrow",0xff8b99ab),
            new LayoutParams(dp(18),dp(18)));
    }

    private LinearLayout group(LinearLayout body,String title) {
        gap(body,22);
        if(!title.isEmpty()){
            TextView heading=text(title,13,MUTED,true);
            heading.setPadding(dp(5),0,0,dp(8));
            body.addView(heading);
        }
        LinearLayout block=column();
        block.setBackground(surface(Color.WHITE,18));
        block.setClipToOutline(true);
        body.addView(block,new LayoutParams(-1,-2));
        return block;
    }

    private LinearLayout option(LinearLayout block,String icon,String title,String detail,Runnable action) {
        if(block.getChildCount()>0){
            View divider=new View(getContext());
            divider.setBackgroundColor(0xffe7ebf0);
            LayoutParams inset=new LayoutParams(-1,dp(1));
            inset.setMarginStart(dp(54));
            block.addView(divider,inset);
        }
        LinearLayout line=row();
        line.setPadding(dp(17),dp(13),dp(15),dp(13));
        line.setMinimumHeight(dp(58));
        line.addView(NativeIcons.view(getContext(),icon,0xff536d8b),new LayoutParams(dp(22),dp(22)));
        LinearLayout labels=column();
        labels.setPadding(dp(15),0,dp(8),0);
        labels.addView(text(title,16,INK,false));
        if(!detail.isEmpty()){
            gap(labels,4);
            labels.addView(text(detail,12,MUTED,false));
        }
        line.addView(labels,new LayoutParams(0,-2,1));
        touch(line,Color.WHITE,0,action);
        block.addView(line,new LayoutParams(-1,-2));
        return line;
    }

    void refreshDutyStatus(){
        if(tab!=4||dutyBadge==null)return;
        RepairDutyService.Status status=RepairDutyService.status(getContext(),snapshot.optString("accountId"));
        if(status==shownStatus)return;
        shownStatus=status;
        int color=switch(status){
            case ONLINE -> 0xff127052;
            case BLOCKED, RETRYING, PAUSED -> 0xff955006;
            default -> MUTED;
        };
        dutyBadge.setText(status.label);
        dutyBadge.setTextColor(color);
        dutyBadge.setBackground(surface((color&0xffffff)|0x14000000,10));
    }

    private void profile(LinearLayout body){
        LinearLayout identity=row();
        identity.setPadding(dp(17),dp(21),dp(15),dp(21));
        TextView avatar=text(snapshot.optString("initial","用"),23,RED,true);
        avatar.setGravity(Gravity.CENTER);
        avatar.setBackground(surface(0xfffaedf0,28));
        FrameLayout picker=new FrameLayout(getContext());
        picker.setContentDescription("更换头像");
        touch(picker,Color.WHITE,28,actions::avatar);
        avatarInitial=avatar;
        picker.addView(avatar,new FrameLayout.LayoutParams(dp(56),dp(56)));
        avatarPhoto=new ImageView(getContext());
        avatarPhoto.setBackground(surface(0xfffaedf0,28));
        avatarPhoto.setClipToOutline(true);
        avatarPhoto.setScaleType(ImageView.ScaleType.CENTER_CROP);
        avatarPhoto.setVisibility(GONE);
        picker.addView(avatarPhoto,new FrameLayout.LayoutParams(dp(56),dp(56)));
        FrameLayout camera=new FrameLayout(getContext());
        camera.setBackground(surface(Color.WHITE,12));
        camera.addView(NativeIcons.view(getContext(),"camera",RED),new FrameLayout.LayoutParams(dp(15),dp(15),Gravity.CENTER));
        picker.addView(camera,new FrameLayout.LayoutParams(dp(23),dp(23),Gravity.END|Gravity.BOTTOM));
        identity.addView(picker,new LayoutParams(dp(60),dp(60)));
        actions.loadAvatar();
        LinearLayout names=column();
        names.setPadding(dp(14),0,dp(8),0);
        TextView name=text(snapshot.optString("name","当前账号"),21,INK,true);
        name.setMaxLines(2);
        name.setEllipsize(android.text.TextUtils.TruncateAt.END);
        names.addView(name);
        gap(names,5);
        names.addView(text(snapshot.optString("role","已登录"),13,MUTED,false));
        identity.addView(names,new LayoutParams(0,-2,1));
        identity.addView(text("个人资料",13,RED,true));
        arrow(identity);
        touch(identity,Color.WHITE,18,()->actions.navigate("/account?tab=profile","个人资料"));
        body.addView(identity,new LayoutParams(-1,-2));

        JSONObject inbox=snapshot.optJSONObject("inbox");
        if(inbox!=null&&inbox.optBoolean("canReadRepair")){
            LinearLayout alerts=option(group(body,""),"bell","工单通知","后台与锁屏提醒",actions::repairAlerts);
            dutyBadge=text("",12,MUTED,true);
            dutyBadge.setPadding(dp(9),dp(5),dp(9),dp(5));
            dutyBadge.setGravity(Gravity.CENTER);
            alerts.addView(dutyBadge);
            alerts.addView(new View(getContext()),new LayoutParams(dp(6),1));
            arrow(alerts);
            refreshDutyStatus();
        }
        if(isAdministrator(snapshot)){
            LinearLayout management=group(body,"系统管理");
            arrow(option(management,"person","账号管理","",()->actions.navigate(ACCOUNT_MANAGEMENT,"账号管理")));
            arrow(option(management,"grid","平台用量","",()->actions.navigate(PLATFORM_USAGE,"平台用量")));
        }
        String version=getContext() instanceof android.app.Activity?AppUpdater.version((android.app.Activity)getContext()):"";
        LinearLayout update=option(group(body,"应用"),"refresh",AppInfo.UPDATE_ENTRY,
                (version.isEmpty()?"":"当前版本 "+version+"  ·  ")+"下载二维码",actions::updates);
        arrow(update);

        body.addView(new Space(getContext()),new LayoutParams(-1,dp(28),1));
        TextView logout=text("退出登录",16,RED,false);
        logout.setGravity(Gravity.CENTER);
        logout.setMinHeight(dp(54));
        touch(logout,Color.WHITE,16,actions::logout);
        body.addView(logout,new LayoutParams(-1,-2));
    }

    private void shortcuts(LinearLayout body){
        List<JSONObject> entries=favorites.entries();
        if(!entries.isEmpty()){
            LinearLayout actions=row();
            actions.setGravity(Gravity.END|Gravity.CENTER_VERTICAL);
            if(entries.size()>1) actions.addView(shortcutAction("排序","调整常用功能顺序",()->sortShortcuts(entries)));
            actions.addView(shortcutAction("管理","编辑常用功能",this::editShortcuts));
            body.addView(actions,new LayoutParams(-1,-2));
            gap(body,8);
            addGrid(body,entries);
            return;
        }
        if(favorites.choices().isEmpty()){
            body.addView(text("当前没有可以添加的功能",14,MUTED,false));
            return;
        }
        TextView add=text("＋ 添加功能",16,RED,true);add.setContentDescription("添加常用功能");add.setGravity(Gravity.CENTER);add.setMinimumHeight(dp(100));touch(add,Color.WHITE,16,this::editShortcuts);body.addView(add,new LayoutParams(-1,-2));
    }
    private TextView shortcutAction(String label,String description,Runnable action){
        TextView button=text(label,14,RED,false);
        button.setGravity(Gravity.CENTER);
        button.setMinWidth(dp(52));
        button.setMinimumHeight(dp(48));
        button.setContentDescription(description);
        touch(button,Color.TRANSPARENT,12,action);
        return button;
    }

    private void sortShortcuts(List<JSONObject> entries){
        if(favoriteDialog!=null&&favoriteDialog.isShowing())return;
        LinearLayout list=column();
        list.setPadding(dp(12),dp(6),dp(12),dp(12));
        renderShortcutOrder(list,entries);
        ScrollView scroll=new ScrollView(getContext());
        scroll.addView(list);
        favoriteDialog=new AppDialog.Builder(getContext())
            .setTitle("调整常用顺序").setView(scroll).setNegativeButton("取消",null)
            .setPositiveButton("保存",(dialog,which)->{
                List<String> paths=new ArrayList<>();
                for(JSONObject entry:entries)paths.add(entry.optString("path"));
                favorites.save(paths);
                select(5);
            }).create();
        favoriteDialog.show();
    }

    private void renderShortcutOrder(LinearLayout list,List<JSONObject> entries){
        list.removeAllViews();
        for(int index=0;index<entries.size();index++){
            final int position=index;
            String label=entries.get(index).optString("label");
            LinearLayout item=row();
            item.setGravity(Gravity.CENTER_VERTICAL);
            item.addView(text((index+1)+"  "+label,14,INK,true),new LayoutParams(0,-2,1));
            TextView up=shortcutAction("上移","上移"+label,()->moveShortcut(list,entries,position,position-1));
            TextView down=shortcutAction("下移","下移"+label,()->moveShortcut(list,entries,position,position+1));
            up.setEnabled(index>0);
            down.setEnabled(index<entries.size()-1);
            if(!up.isEnabled())up.setTextColor(MUTED);
            if(!down.isEnabled())down.setTextColor(MUTED);
            item.addView(up);
            item.addView(down);
            list.addView(item,new LayoutParams(-1,-2));
        }
    }

    private void moveShortcut(LinearLayout list,List<JSONObject> entries,int from,int to){
        java.util.Collections.swap(entries,from,to);
        renderShortcutOrder(list,entries);
    }

    private void editShortcuts(){
        if(favoriteDialog!=null&&favoriteDialog.isShowing())return;
        List<JSONObject> choices=favorites.choices();
        if(choices.isEmpty())return;
        List<String> selected=new ArrayList<>(favorites.paths());
        LinearLayout body=column();
        body.setPadding(dp(12),dp(6),dp(12),dp(14));
        LinearLayout line=null;
        String group="";
        int count=0;
        List<View> suggested=new ArrayList<>();
        List<String> candidates=Arrays.asList("/professional-inspection","/maintenance-records","/inventory",
                "/inventory-count","/warehouse-3d","/fire-inspection","/replenishment","/knowledge");
        for(JSONObject entry:choices){
            String category=entry.optString("group");
            if(!category.equals(group)){
                if(line!=null&&count%2!=0)line.addView(new View(getContext()),new LayoutParams(0,dp(100),1));
                group=category;
                gap(body,12);
                body.addView(text(group,12,MUTED,true));
                gap(body,6);
                count=0;
            }
            if(count%2==0){
                line=row();
                body.addView(line,new LayoutParams(-1,-2));
            }
            count++;
            String path=entry.optString("path"),label=entry.optString("label");
            LinearLayout card=column();
            card.setTag("favorite-choice:"+path);
            card.setPadding(dp(12),dp(12),dp(12),dp(12));
            card.setGravity(Gravity.CENTER);
            LinearLayout top=row();
            top.addView(NativeIcons.view(getContext(),NativeIcons.forPath(path),featureColor(path)),new LayoutParams(dp(25),dp(25)));
            TextView tick=text(selected.contains(path)?"✓":"＋",18,RED,true);
            tick.setGravity(Gravity.RIGHT);
            top.addView(tick,new LayoutParams(0,dp(28),1));
            card.addView(top);
            gap(card,10);
            TextView name=text(label,13,INK,false);
            name.setMaxLines(2);
            card.addView(name);
            card.setSelected(selected.contains(path));
            card.setContentDescription(label+(card.isSelected()?"，已选择":"，未选择"));
            touch(card,card.isSelected()?0xfffcecf0:0xfff3f5f8,12,()->{
                if(!selected.remove(path))selected.add(path);
                card.setSelected(selected.contains(path));
                card.setBackground(surface(card.isSelected()?0xfffcecf0:0xfff3f5f8,12));
                tick.setText(card.isSelected()?"✓":"＋");
                card.setContentDescription(label+(card.isSelected()?"，已选择":"，未选择"));
            });
            LayoutParams params=new LayoutParams(0,dp(104),1);
            params.setMargins(dp(4),dp(4),dp(4),dp(4));
            line.addView(card,params);
            if(selected.isEmpty()&&suggested.size()<3&&candidates.contains(path))suggested.add(card);
        }
        if(line!=null&&count%2!=0)line.addView(new View(getContext()),new LayoutParams(0,dp(100),1));
        if(suggested.size()>1){
            String label="勾选推荐项（"+suggested.size()+"）";
            body.addView(shortcutAction(label,label,()->{
                for(View card:suggested)if(!card.isSelected())card.performClick();
            }),0);
        }
        ScrollView scroll=new ScrollView(getContext());
        scroll.addView(body);
        favoriteDialog=new AppDialog.Builder(getContext()).setTitle("选择常用功能").setView(scroll)
            .setNegativeButton("取消",null)
            .setPositiveButton("保存",(dialog,which)->{favorites.save(selected);select(5);}).create();
        favoriteDialog.show();
    }
    @Override protected void onDetachedFromWindow(){
        if(favoriteDialog!=null){favoriteDialog.dismiss();favoriteDialog=null;}
        if(accessDialog!=null){accessDialog.dismiss();accessDialog=null;}
        super.onDetachedFromWindow();
    }

}
