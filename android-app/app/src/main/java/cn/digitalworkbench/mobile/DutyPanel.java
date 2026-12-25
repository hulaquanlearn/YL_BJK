package cn.digitalworkbench.mobile;

import android.content.Context;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

/** No account identifiers or addresses are displayed or stored here. */
@android.annotation.SuppressLint("ViewConstructor") // Built from the current service state, never inflated.
final class DutyPanel extends LinearLayout {
    private final TextView mail;
    private final LinearLayout mailRow;
    private final View arrow;
    private final LinearLayout channels;
    private final View channelRule;

    DutyPanel(Context context, RepairDutyService.Status status) {
        super(context);
        setOrientation(VERTICAL);
        setPadding(dp(18),0,dp(18),0);
        LinearLayout card = new LinearLayout(context);
        card.setOrientation(VERTICAL);
        card.setBackground(AppDialog.surface(context,NativeHome.PAPER,14));
        addView(card);
        TextView state = value();
        state.setText(status.label);
        state.setTextColor(switch(status){
            case ONLINE -> 0xff127052;
            case BLOCKED, RETRYING, PAUSED -> 0xff955006;
            default -> 0xff45566d;
        });
        card.addView(row("后台提醒",state));
        View rule = new View(context);
        rule.setBackgroundColor(0xffe1e6ed);
        LayoutParams line = new LayoutParams(-1,dp(1));
        line.setMarginStart(dp(14));
        line.setMarginEnd(dp(14));
        card.addView(rule,line);
        mail = value();
        mail.setTag("duty-mail-status");
        mail.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);
        mailRow = row("QQ 邮箱",mail);
        mailRow.setTag("duty-mail");
        arrow = NativeIcons.view(context,"arrow",NativeHome.MUTED);
        mailRow.addView(arrow,new LayoutParams(dp(18),dp(18)));
        card.addView(mailRow);
        channelRule = new View(context);
        channelRule.setBackgroundColor(0xffe1e6ed);
        card.addView(channelRule,new LayoutParams(line));
        channels = row("通知渠道",value());
        channels.setTag("duty-channels");
        channels.addView(NativeIcons.view(context,"arrow",NativeHome.MUTED),new LayoutParams(dp(18),dp(18)));
        channels.setBackgroundResource(android.R.drawable.list_selector_background);
        card.addView(channels);
        setChannels(null);
        updateMail("查询中",null);
    }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private TextView value() {
        TextView text = new TextView(getContext());
        text.setGravity(Gravity.END);
        text.setTextColor(0xff45566d);
        text.setTextSize(14);
        return text;
    }
    private LinearLayout row(String name, TextView state) {
        LinearLayout row = new LinearLayout(getContext());
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setMinimumHeight(dp(54));
        row.setPadding(dp(14),dp(10),dp(12),dp(10));
        TextView title = new TextView(getContext());
        title.setText(name);
        title.setTextSize(15);
        title.setTextColor(NativeHome.INK);
        title.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        row.addView(title,new LayoutParams(0,-2,1));
        row.addView(state,new LayoutParams(0,-2,1.2f));
        return row;
    }
    void setChannels(Runnable open) {
        int visibility = open == null ? GONE : VISIBLE;
        channelRule.setVisibility(visibility);
        channels.setVisibility(visibility);
        channels.setOnClickListener(open == null ? null : v -> open.run());
        channels.setClickable(open != null);
        channels.setFocusable(open != null);
    }
    void updateMail(String label, Runnable manage) {
        mail.setText(label);
        arrow.setVisibility(manage == null ? GONE : VISIBLE);
        mailRow.setOnClickListener(manage == null ? null : v -> manage.run());
        mailRow.setClickable(manage != null);
        mailRow.setFocusable(manage != null);
        mailRow.setContentDescription(manage == null ? null : "管理邮箱，QQ 邮箱，" + label);
        if (manage != null) mailRow.setBackgroundResource(android.R.drawable.list_selector_background);
    }
}
