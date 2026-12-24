package top.bygxsj.ysjy;
import android.app.*;
import android.content.*;
import android.os.*;
import android.widget.*;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
public class Main extends Activity {
 static synchronized String key(Context c){
  SharedPreferences p=c.getSharedPreferences("local",0);String k=p.getString("key",null);
  if(k==null){byte[] bytes=new byte[32];new java.security.SecureRandom().nextBytes(bytes);k=android.util.Base64.encodeToString(bytes,11);if(!p.edit().putString("key",k).commit())throw new IllegalStateException();}return k;
 }
 LinearLayout page; TextView status; Button toggle;
 int dp(int x){return Math.round(x*getResources().getDisplayMetrics().density);}
 TextView label(String s,int size,int color){TextView v=new TextView(this);v.setText(s);v.setTextSize(size);v.setTextColor(color);v.setPadding(0,dp(10),0,dp(8));v.setLineSpacing(dp(3),1);page.addView(v);return v;}
 Button button(String s,boolean primary,View.OnClickListener click){
  Button b=new Button(this);b.setText(s);b.setAllCaps(false);b.setTextColor(primary?0xffffffff:0xff185a55);
  GradientDrawable shape=new GradientDrawable();shape.setColor(primary?0xff15564f:0xffe1f0ea);shape.setCornerRadius(dp(15));b.setBackground(shape);b.setOnClickListener(click);
  LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,dp(52));lp.setMargins(0,dp(6),0,dp(6));page.addView(b,lp);return b;
 }
 void copy(String text,boolean secret){ClipData clip=ClipData.newPlainText("银时金忆",text);if(secret){PersistableBundle flags=new PersistableBundle();flags.putBoolean("android.content.extra.IS_SENSITIVE",true);clip.getDescription().setExtras(flags);}getSystemService(ClipboardManager.class).setPrimaryClip(clip);if(Build.VERSION.SDK_INT<33)Toast.makeText(this,"已复制",Toast.LENGTH_SHORT).show();}
 public void onCreate(Bundle state){super.onCreate(state);
  ScrollView scroll=new ScrollView(this);scroll.setBackgroundColor(0xfff8f8f2);page=new LinearLayout(this);page.setOrientation(LinearLayout.VERTICAL);scroll.addView(page);int pad=dp(24);page.setPadding(pad,pad,pad,pad);
  if(Build.VERSION.SDK_INT>=35)scroll.setOnApplyWindowInsetsListener((v,in)->{android.graphics.Insets bars=in.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return in;});
  setContentView(scroll);String url="http://127.0.0.1:8787/mcp";
  label("M C P     /     本机记忆库",13,0xff916636);label("银时金忆",32,0xff153f39).setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
  status=label("",16,0xff35645e);
  toggle=button("启动服务",true,v->{Intent intent=new Intent(this,Memory.class);if(Memory.active==null)startForegroundService(intent);else stopService(intent);});
  try{byte[] digest=java.security.MessageDigest.getInstance("SHA-256").digest(key(this).getBytes("UTF-8"));
   label("本机密钥指纹  "+android.util.Base64.encodeToString(digest,11).substring(0,10)+"  ·  v1.1",14,0xff35645e);
  }catch(Exception e){label("密钥读取失败",14,0xff805635);}
  button("角色运行详情与记忆库",false,v->new Panel(this).list());
  label("连接吃药机",21,0xff153f39);label(url,16,0xff34504c);
  button("复制 MCP 地址",false,v->copy(url,false));button("复制 Authorization（含 Bearer）",false,v->copy("Bearer "+key(this),true));button("仅复制密钥",false,v->copy(key(this),true));
  label("角色设置",21,0xff153f39);label("开场     session_start\n检索     search_memories\n写入     write_memory\n\n三个 personId 填相同编号，如 role01。换角色请换编号。",16,0xff34504c);
  label("只在本机保存。卸载或清除数据会丢失记忆和密钥。请勿分享密钥。",14,0xff805635);
 }
 Runnable refresh=new Runnable(){public void run(){Local s=Memory.active;status.setText(s==null?Memory.message:"●  运行中  "+android.text.format.DateUtils.formatElapsedTime(Math.max(0,(System.currentTimeMillis()-s.started)/1000))+"\n"+s.last+"\n最近鉴权请求  "+Book.time(s.contact));toggle.setText(s==null?"启动服务":"停止服务");status.postDelayed(this,800);}};
 protected void onResume(){super.onResume();refresh.run();}
 protected void onPause(){status.removeCallbacks(refresh);super.onPause();}
}
