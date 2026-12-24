package top.bygxsj.ysjy;
import android.app.*;
import android.content.*;
import android.widget.*;
import android.view.*;
import java.time.*;
import java.util.*;
import org.json.*;
class Panel {
 final Main c;
 Panel(Main c){this.c=c;}
 AlertDialog.Builder box(String title){return new AlertDialog.Builder(c).setTitle(title).setNegativeButton("返回",null);}
 void note(String title,String text){box(title).setMessage(text).show();}
 void list(){
  List<String> ids=Book.roles(c);
  if(ids.isEmpty()){note("还没有角色调用","握手和读取工具列表不计入角色记录。请在吃药机保存三个工具的 personId，打开一次对话后查看。");return;}
  String[] names=new String[ids.size()];int i=0;
  for(String id:ids){SharedPreferences p=Book.prefs(c,id);names[i++]=p.getString("alias",id)+"   ·   "+Book.state(p)+"\n活跃 "+p.getStringSet("days",Collections.emptySet()).size()+" 天    "+Book.time(p.getLong("last",0));}
  box("角色分区 · "+ids.size()).setItems(names,(d,k)->detail(ids.get(k))).show();
 }
 LinearLayout column(){LinearLayout v=new LinearLayout(c);v.setOrientation(1);int n=c.dp(18);v.setPadding(n,0,n,n);return v;}
 ScrollView wrap(LinearLayout v){ScrollView s=new ScrollView(c);s.addView(v);return s;}
 TextView text(LinearLayout v,String s){TextView t=new TextView(c);t.setTextSize(15);t.setTextColor(0xff20524b);t.setPadding(0,18,0,18);t.setText(s);v.addView(t);return t;}
 void action(LinearLayout v,String s,Runnable r){Button b=new Button(c);b.setText(s);b.setAllCaps(false);b.setOnClickListener(x->r.run());v.addView(b);}
 EditText input(LinearLayout v,String hint,String value){EditText e=new EditText(c);e.setSingleLine();e.setHint(hint);e.setText(value);v.addView(e);return e;}
 void detail(String id){
  SharedPreferences p=Book.prefs(c,id);LinearLayout v=column();TextView stats=text(v,"");
  for(String tab:new String[]{"今日","昨日","按月","日记","网络","全部记忆"}) action(v,tab,()->browse(id,tab));
  action(v,"最近调用记录",()->note("调用记录",p.getString("log","暂无记录")));
  action(v,"修改角色显示名",()->{EditText e=new EditText(c);e.setText(p.getString("alias",id));box("显示名不改变记忆编号").setView(e).setPositiveButton("保存",(d,k)->{String s=e.getText().toString().trim();p.edit().putString("alias",s.isEmpty()?id:s).apply();}).show();});
  action(v,"AI 自动提炼设置",()->settings(id));
  text(v,"仅统计升级后成功调用的自然日。同一天多次调用只算一天。显示名只在本机使用。");
  AlertDialog dialog=box("角色运行详情").setView(wrap(v)).show();
  Runnable tick=new Runnable(){public void run(){if(!dialog.isShowing())return;
   StringBuilder s=new StringBuilder(p.getString("alias",id)+"  ·  "+id+"\n"+Book.state(p)+"\n活跃天数  "+p.getStringSet("days",Collections.emptySet()).size()+" 天\n首次成功  "+Book.time(p.getLong("first",0))+"\n最近成功  "+Book.time(p.getLong("last",0)));
   for(String a:new String[]{"开场","检索","写入"})s.append("\n").append(a).append("  ").append(p.getInt(a+"数",0)).append(" 次  ").append(p.getString(a,""));
   stats.setText(s+"\nAI  ·  "+(p.getBoolean("ai",false)?p.getString("progress","已开启"):"未开启"));stats.postDelayed(this,1500);
  }};tick.run();dialog.setOnDismissListener(d->stats.removeCallbacks(tick));
 }
 void browse(String id,String tab){new Thread(()->{try{
  JSONArray a=Book.rows(c,id);ArrayList<String> titles=new ArrayList<>();ArrayList<JSONObject> records=new ArrayList<>();TreeSet<String> months=new TreeSet<>(Collections.reverseOrder());
  String today=LocalDate.now().toString(),yesterday=LocalDate.now().minusDays(1).toString();
  for(int i=a.length()-1;i>=0;i--){JSONObject r=a.getJSONObject(i);String date=Book.time(r.getLong("createdAt"));months.add(date.substring(0,7));JSONObject ai=r.optJSONObject("analysis");String t=r.getString("text");
   if(tab.equals("今日")&&!date.startsWith(today)||tab.equals("昨日")&&!date.startsWith(yesterday)||tab.matches("[0-9]{4}-[0-9]{2}")&&!date.startsWith(tab))continue;
   if(tab.equals("日记"))t=ai==null?"":ai.optString("diary");if(tab.equals("网络"))t=ai==null?"":ai.optString("networkQuote");if(t.isEmpty())continue;
   titles.add(date+" · "+(ai==null?"原始写入":"已提炼")+"\n"+t.substring(0,Math.min(t.length(),70)));records.add(r);
  }
  c.runOnUiThread(()->{if(c.isDestroyed()||c.isFinishing())return;
   if(titles.isEmpty()){note(tab,"暂无对应记录。日记与网络仅展示提炼出的纪事和有原文依据的网络互动。");return;}
   if(tab.equals("按月")){String[] m=months.toArray(new String[0]);box("写入月份").setItems(m,(d,k)->browse(id,m[k])).show();return;}
   box(tab+" · "+titles.size()).setItems(titles.toArray(new String[0]),(d,k)->entry(id,records.get(k))).show();});
 }catch(Exception e){c.runOnUiThread(()->note("读取失败","未改动原文件"));}}).start();}
 void entry(String id,JSONObject r){StringBuilder t=new StringBuilder("吃药机写入 · "+Book.time(r.optLong("createdAt"))+"\n"+r.optString("text"));JSONObject ai=r.optJSONObject("analysis");
  if(ai!=null){t.append("\n\n总结\n"+ai.optString("summary")+"\n\n日记片段\n"+ai.optString("diary")+"\n\n网络原文\n"+ai.optString("networkQuote"));JSONArray events=ai.optJSONArray("events");
   for(int i=0;events!=null&&i<events.length();i++){JSONObject ev=events.optJSONObject(i),g=ev.optJSONObject("ratings");t.append("\n\n"+ev.optString("fullText")+"\n身体 "+g.optInt("body")+"   情绪 "+g.optInt("emotion")+"   重要 "+g.optInt("importance")+"\n线索 "+ev.optJSONArray("triggers"));JSONArray quotes=ev.optJSONArray("evidence");for(int j=0;j<quotes.length();j++)t.append("\n依据 · "+quotes.optJSONObject(j).optString("quote"));}}
  AlertDialog.Builder b=box("记忆详情").setMessage(t.toString());if(Book.prefs(c,id).getBoolean("ai",false))b.setPositiveButton("发送此条提炼",(d,k)->{Memory m=Memory.instance;if(m==null)note("服务已停止","请先启动服务");else m.analyze(id,r);});b.show();}
 void settings(String id){SharedPreferences p=Book.prefs(c,id);LinearLayout v=column();text(v,"开启后将此角色新增写入的文字和时间发送给指定模型，可能产生费用。旧记录可逐条选择发送。密钥保存在本机应用内。填写完整 HTTPS 接口，如 https://域名/v1/chat/completions。");
  EditText url=input(v,"完整接口地址",p.getString("url","")),model=input(v,"模型名称",p.getString("model","")),key=input(v,"模型 API 密钥（请重新输入）","");key.setInputType(129);
  box("AI 自动提炼 · "+id).setView(wrap(v)).setNeutralButton("关闭并清除模型密钥",(d,k)->p.edit().putBoolean("ai",false).remove("token").apply()).setPositiveButton("同意并开启",(d,k)->{
   String u=url.getText().toString().trim(),m=model.getText().toString().trim(),secret=key.getText().toString().trim();if(!u.startsWith("https://")||m.isEmpty()||secret.isEmpty()){note("未保存","请填完整 HTTPS 地址、模型和模型密钥");return;}
   p.edit().putString("url",u).putString("model",m).putString("token",secret).putBoolean("ai",true).putString("progress","已开启 · 等待新增写入").apply();}).show();}
}
