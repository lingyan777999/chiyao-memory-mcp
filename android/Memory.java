package top.bygxsj.ysjy;
import android.app.*;
import android.content.*;
import android.os.*;
import android.webkit.WebView;
import java.util.concurrent.*;
import java.io.*;
import org.json.*;
public class Memory extends Service {
 static volatile Local active;
 static volatile String message="服务未启动";
 WebView js;
 Local server;
 static volatile Memory instance;
 ExecutorService queue=Executors.newSingleThreadExecutor();
 void analyze(String who,JSONObject row){
  SharedPreferences prefs=Book.prefs(this,who);
  prefs.edit().putString("progress","等待提炼").apply();
  queue.submit(()->{
   try{
    if(!prefs.getBoolean("ai",false)||instance!=this)return;
    prefs.edit().putString("progress","正在提炼").apply();
    JSONObject result=Extract.run(this,who,row);
    synchronized(server){
     if(instance!=this||!prefs.getBoolean("ai",false))return;
     JSONArray rows=Book.rows(this,who);boolean found=false;
     for(int i=0;i<rows.length();i++){
      JSONObject current=rows.getJSONObject(i);
      if(current.getString("id").equals(row.getString("id")) && current.getString("text").equals(row.getString("text"))){current.put("analysis",result);found=true;break;}
     }
     if(!found)throw new IOException();
     Local.save(Book.path(this,who),rows);
    }
    prefs.edit().putString("progress","提炼完成 · "+Book.time(System.currentTimeMillis())).apply();
   }catch(Exception e){prefs.edit().putString("progress","提炼失败，原文保留。请检查接口、模型、额度、格式及引用证据").apply();}
  });
 }
 public IBinder onBind(Intent i){return null;}
 public int onStartCommand(Intent i,int flags,int id){
  if(server!=null)return START_NOT_STICKY;
  try{
   getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("memory","本机记忆服务",NotificationManager.IMPORTANCE_LOW));
   PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,Main.class),PendingIntent.FLAG_IMMUTABLE);
   startForeground(1,new Notification.Builder(this,"memory").setSmallIcon(android.R.drawable.ic_menu_recent_history).setContentTitle("银时金忆正在运行").setContentText("仅本机可用 · 点此管理服务").setContentIntent(open).setOngoing(true).build());
   js=new WebView(this);js.getSettings().setBlockNetworkLoads(true);js.getSettings().setAllowFileAccess(false);js.getSettings().setAllowContentAccess(false);js.getSettings().setJavaScriptEnabled(true);
   String code;
   try(java.util.Scanner sc=new java.util.Scanner(getAssets().open("rank.js"),"UTF-8")){code=sc.useDelimiter("\\A").next();}
   Handler handler=new Handler(getMainLooper());
   server=new Local(getNoBackupFilesDir(),Main.key(this),(items,query,opening)->{
     CompletableFuture<String> answer=new CompletableFuture<>();
     String args=JSONObject.quote(items.toString()).replace("\u2028","\\u2028").replace("\u2029","\\u2029");
     String script="(function(){\n"+code+"\nreturn bygRecallRank(JSON.parse("+args+"),"+JSONObject.quote(query)+",{opening:"+opening+"});})()";
     handler.post(()->{if(js!=null)js.evaluateJavascript(script,answer::complete);});
     String result=answer.get(8,TimeUnit.SECONDS);new JSONArray(result);return result;
   });
   server.events=(who,tool,detail,ok)->{
     Book.record(this,who,tool,detail,ok);
     if(ok && tool.equals("write_memory") && detail.equals("已保存")){
       try{JSONArray a=Book.rows(this,who); JSONObject row=a.getJSONObject(a.length()-1);
         if(Book.prefs(this,who).getBoolean("ai",false)) analyze(who,row);
       }catch(Exception e){Book.prefs(this,who).edit().putString("progress","待重试").apply();}
     }
   };
   server.start(6000,false);instance=this;active=server;message="服务已停止";
  }catch(Exception e){message="启动失败，请检查 8787 端口或更新系统 WebView";stopSelf();}
  return START_NOT_STICKY;
 }
 public void onDestroy(){instance=null;queue.shutdownNow();active=null;if(server!=null)server.stop();if(js!=null){js.destroy();js=null;}super.onDestroy();}
}
