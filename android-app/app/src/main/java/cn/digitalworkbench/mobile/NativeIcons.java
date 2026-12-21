package cn.digitalworkbench.mobile;
import android.content.Context;
import android.widget.ImageView;

/** Pinned Lucide vector assets, with one consistent stroke and tint. */
final class NativeIcons {
    static int resource(String type) {
        switch(type) {
            case "person":return R.drawable.ic_lucide_user_round;
            case "star":return R.drawable.ic_lucide_star;
            case "bell":return R.drawable.ic_message_bell;
            case "arrow":return R.drawable.ic_lucide_chevron_right;
            case "logout":return R.drawable.ic_lucide_log_out;
            case "refresh":return R.drawable.ic_lucide_refresh_cw;
            case "book":return R.drawable.ic_lucide_book_open;
            case "robot":return R.drawable.ic_lucide_cpu;
            case "inquiry":return R.drawable.ic_lucide_messages_square;
            case "inventory":return R.drawable.ic_lucide_package_search;
            case "movement":return R.drawable.ic_lucide_arrow_left_right;
            case "cart":return R.drawable.ic_lucide_shopping_cart;
            case "toolbox":return R.drawable.ic_toolbox;
            case "layers":return R.drawable.ic_lucide_boxes;
            case "check":return R.drawable.ic_lucide_clipboard_check;
            case "fire":return R.drawable.ic_lucide_fire_extinguisher;
            case "agv":return R.drawable.ic_lucide_forklift;
            case "camera":return R.drawable.ic_lucide_camera;
            case "maintenance":return R.drawable.ic_lucide_wrench;
            case "repair":return R.drawable.ic_repair_ticket;
            case "inspection":return R.drawable.ic_lucide_clipboard_list;
            case "password":return R.drawable.ic_lucide_key_round;
            default:return R.drawable.ic_lucide_layout_grid;
        }
    }
    static ImageView view(Context c,String type,int color) {
        ImageView icon=new ImageView(c);icon.setImageResource(resource(type));icon.setColorFilter(color);icon.setScaleType(ImageView.ScaleType.FIT_CENTER);icon.setImportantForAccessibility(ImageView.IMPORTANT_FOR_ACCESSIBILITY_NO);return icon;
    }
    static String forPath(String p){
        // Match the route, not words inside filters or query values.
        String route=p==null?"":p.split("[?#]",2)[0];
        switch(route) {
            case "/inventory":return "inventory";
            case "/movements":return "movement";
            case "/replenishment":return "cart";
            case "/tool-ledger":return "toolbox";
            case "/warehouse-3d":return "layers";
            case "/inventory-count":return "camera";
            case "/check":return "check";
            case "/robot-program":return "robot";
            case "/knowledge":return "book";
            case "/intelligent-inquiry":return "inquiry";
            case "/fire-inspection":return "fire";
            case "/repair-orders":return "repair";
            case "/maintenance-records":return "maintenance";
            case "/professional-inspection":return "inspection";
            case "/agv-vehicles":return "agv";
            case "/control-passwords":return "password";
            case "/account":return "person";
            default:return "grid";
        }
    }
}
