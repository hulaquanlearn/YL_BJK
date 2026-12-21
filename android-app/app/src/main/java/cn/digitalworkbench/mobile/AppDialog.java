package cn.digitalworkbench.mobile;

import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.View;
import android.view.WindowManager;
import android.widget.*;

import static android.view.ViewGroup.LayoutParams.MATCH_PARENT;
import static android.view.ViewGroup.LayoutParams.WRAP_CONTENT;
import static cn.digitalworkbench.mobile.NativeHome.*;

/** Shared native panel. Keep AlertDialog cancellation, focus and dismissal semantics. */
final class AppDialog extends AlertDialog {
    private Button positive, negative, neutral;
    private final Context host;
    private final int maxWidth;

    static final class Builder {
        final Context host;
        String title, message, primary, secondary, link;
        DialogInterface.OnClickListener confirm, cancel, other, select;
        DialogInterface.OnCancelListener onCancel;
        String[] options;
        boolean cancelable = true;
        View content;
        Builder(Context host) { this.host = host; }
        Builder setTitle(String text) { title = text; return this; }
        Builder setMessage(String text) { message = text; return this; }
        Builder setView(View view) { content = view; return this; }
        Builder setItems(String[] items, DialogInterface.OnClickListener action) { options = items; select = action; return this; }
        Builder setCancelable(boolean value) { cancelable = value; return this; }
        Builder setOnCancelListener(DialogInterface.OnCancelListener action) { onCancel = action; return this; }
        Builder setPositiveButton(String text, DialogInterface.OnClickListener action) { primary = text; confirm = action; return this; }
        Builder setNegativeButton(String text, DialogInterface.OnClickListener action) { secondary = text; cancel = action; return this; }
        Builder setNeutralButton(String text, DialogInterface.OnClickListener action) { link = text; other = action; return this; }
        AppDialog create() { return new AppDialog(this); }
        AppDialog show() { AppDialog dialog = create(); dialog.show(); return dialog; }
    }

    static AlertDialog exporting(Context context, Runnable cancel) {
        ProgressBar spinner = new ProgressBar(context);
        AlertDialog dialog = new Builder(context).setTitle("正在导出").setView(spinner)
            .setNegativeButton("取消导出", (d, i) -> cancel.run())
            .setOnCancelListener(d -> cancel.run()).create();
        dialog.setCanceledOnTouchOutside(false);
        dialog.show();
        return dialog;
    }

    private int dp(int size) { return Math.round(size * host.getResources().getDisplayMetrics().density); }
    static GradientDrawable surface(Context context, int color, int radius) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(radius * context.getResources().getDisplayMetrics().density);
        return shape;
    }
    private LinearLayout column() {
        LinearLayout view = new LinearLayout(host);
        view.setOrientation(LinearLayout.VERTICAL);
        return view;
    }
    private TextView label(String value, boolean heading) {
        TextView text = new TextView(host);
        text.setText(value);
        text.setTextColor(heading ? INK : MUTED);
        text.setTextSize(heading ? 19 : 15);
        text.setLineSpacing(dp(3), 1);
        if (heading) {
            text.setTypeface(null, Typeface.BOLD);
            androidx.core.view.ViewCompat.setAccessibilityHeading(text, true);
        }
        return text;
    }
    private Button action(String text, int which, DialogInterface.OnClickListener listener) {
        Button button = new Button(host);
        boolean primary = which == BUTTON_POSITIVE;
        button.setAllCaps(false);
        button.setText(text);
        button.setSingleLine(false);
        button.setShadowLayer(0, 0, 0, Color.TRANSPARENT);
        button.setTextSize(15);
        button.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        button.setTextColor(primary ? Color.WHITE : which == BUTTON_NEUTRAL ? RED : INK);
        button.setMinWidth(0);
        button.setMinHeight(dp(48));
        button.setPadding(dp(9), dp(10), dp(9), dp(10));
        button.setStateListAnimator(null);
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(0x20000000),
            surface(host, primary ? RED : which == BUTTON_NEUTRAL ? Color.WHITE : PAPER, 13), null));
        button.setOnClickListener(v -> {
            if (!isShowing()) return;
            dismiss();
            if (listener != null) listener.onClick(this, which);
        });
        return button;
    }

    private AppDialog(Builder b) {
        super(b.host);
        host = b.host;
        setCancelable(b.cancelable);
        setCanceledOnTouchOutside(b.cancelable);
        setOnCancelListener(b.onCancel);
        maxWidth = dp(b.content instanceof ScrollView ? 480 : 394);
        LinearLayout panel = column();
        if (b.title != null) {
            getWindow().setTitle(b.title);
            // The custom view supplies the only visible title.
            TextView title = label(b.title, true);
            title.setPadding(dp(20), dp(19), dp(20), dp(14));
            panel.addView(title);
        }
        LinearLayout body = column();
        if (b.message != null) {
            TextView text = label(b.message, b.title == null && b.message.length() < 24);
            text.setId(android.R.id.message);
            text.setPadding(dp(20), b.title == null ? dp(20) : 0, dp(20), dp(6));
            body.addView(text);
        }
        if (b.options != null) {
            body.setPadding(dp(18), 0, dp(18), 0);
            for (int i=0; i<b.options.length; i++) {
                Button option = action(b.options[i], i, b.select);
                LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT);
                params.bottomMargin = dp(6);
                body.addView(option, params);
            }
        }
        if (b.content instanceof EditText) body.setPadding(dp(16), 0, dp(16), 0);
        if (b.content != null) body.addView(b.content);
        if (b.link != null) {
            neutral = action(b.link, BUTTON_NEUTRAL, b.other);
            neutral.setId(android.R.id.button3);
            body.addView(neutral);
        }
        if (b.content instanceof ScrollView || b.title == null && b.content != null && b.message == null) {
            panel.addView(body, new LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, 1));
        } else {
            ScrollView scroll = new ScrollView(host);
            scroll.addView(body);
            panel.addView(scroll, new LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, 1));
        }
        if (b.secondary != null || b.primary != null) {
            LinearLayout buttons = new LinearLayout(host);
            buttons.setPadding(dp(18), dp(14), dp(18), dp(18));
            int width = Math.min(maxWidth, host.getResources().getDisplayMetrics().widthPixels - dp(36));
            if (b.secondary != null) {
                negative = action(b.secondary, BUTTON_NEGATIVE, b.cancel);
                negative.setId(android.R.id.button2);
            }
            if (b.primary != null) {
                positive = action(b.primary, BUTTON_POSITIVE, b.confirm);
                positive.setId(android.R.id.button1);
            }
            boolean stack = positive != null && negative != null &&
                Math.max(positive.getPaint().measureText(b.primary), negative.getPaint().measureText(b.secondary)) + dp(20) > (width - dp(46)) / 2;
            if (stack) buttons.setOrientation(LinearLayout.VERTICAL);
            if (negative != null) buttons.addView(negative, new LinearLayout.LayoutParams(stack ? MATCH_PARENT : 0, WRAP_CONTENT, stack ? 0 : 1));
            if (positive != null) {
                LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(stack ? MATCH_PARENT : 0, WRAP_CONTENT, stack ? 0 : 1);
                if (negative != null) {
                    if (stack) params.topMargin = dp(10);
                    else params.setMarginStart(dp(10));
                }
                buttons.addView(positive, params);
            }
            panel.addView(buttons);
        }
        // A short landscape window or enlarged text must never clip the last action.
        if (host.getResources().getConfiguration().screenHeightDp < 450 ||
                host.getResources().getConfiguration().fontScale > 1.3f) {
            ScrollView all = new ScrollView(host);
            all.addView(panel);
            setView(all);
        } else setView(panel);
    }
    @Override public Button getButton(int which) {
        return switch (which) {
            case BUTTON_POSITIVE -> positive;
            case BUTTON_NEGATIVE -> negative;
            case BUTTON_NEUTRAL -> neutral;
            default -> null;
        };
    }
    @Override protected void onStart() {
        super.onStart();
        android.view.Window window = getWindow();
        if (window == null) return;
        // Avoid scaling the rendered text during the system dialog animation.
        window.setWindowAnimations(0);
        int width = Math.min(maxWidth, Math.round(host.getResources().getConfiguration().screenWidthDp *
            host.getResources().getDisplayMetrics().density) - dp(36));
        window.setLayout(width, WRAP_CONTENT);
        window.setBackgroundDrawable(surface(host, Color.WHITE, 22));
        window.getDecorView().setClipToOutline(true);
        window.setDimAmount(.36f);
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
    }
}
