package top.bygxsj.ysjy;
import android.content.*;
import java.util.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.nio.file.*;
import java.io.*;
import org.json.*;
class Book {
 static SharedPreferences prefs(Context c,String id){return c.getSharedPreferences("stats-"+id,0);}
 static String time(long t){return t==0?"暂无":Instant.ofEpochMilli(t).atZone(ZoneId.systemDefault()).format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"));}
 static void record(Context c,String who,String tool,String detail,boolean ok){
  SharedPreferences p=prefs(c,who);long t=System.currentTimeMillis();
  String action=tool.equals("session_start")?"开场":tool.equals("search_memories")?"检索":tool.equals("write_memory")?"写入":"未知工具";
  String line=time(t)+"  "+action+" · "+detail;
  String log=line+"\n"+p.getString("log","");
  SharedPreferences.Editor e=p.edit().putString("log",log.substring(0,Math.min(log.length(),1800))).putLong("attempt",t).putBoolean("ok",ok);
  if(ok){Set<String> days=new HashSet<>(p.getStringSet("days",Collections.emptySet()));days.add(LocalDate.now().toString());
   e.putStringSet("days",days).putLong("first",p.getLong("first",t)).putLong("last",t).putString(action,line).putInt(action+"数",p.getInt(action+"数",0)+1);}
  e.commit();
  SharedPreferences index=c.getSharedPreferences("index",0);index.edit().putLong(who,t).commit();
 }
 static Path path(Context c,String id){if(!Local.valid(id))throw new IllegalArgumentException();return new File(c.getNoBackupFilesDir(),"role-"+id+".json").toPath();}
 static JSONArray rows(Context c,String id)throws Exception{Path f=path(c,id);return Files.exists(f)?new JSONArray(new String(Files.readAllBytes(f),"UTF-8")):new JSONArray();}
 static List<String> roles(Context c){SharedPreferences p=c.getSharedPreferences("index",0);Set<String> ids=new HashSet<>(p.getAll().keySet());String[] files=c.getNoBackupFilesDir().list();if(files!=null)for(String f:files)if(f.startsWith("role-")&&f.endsWith(".json"))ids.add(f.substring(5,f.length()-5));List<String> list=new ArrayList<>(ids);list.sort((a,b)->Long.compare(p.getLong(b,0),p.getLong(a,0)));return list;}
 static String state(SharedPreferences p){Local s=Memory.active;if(s==null)return "服务已停止";if(p.getLong("attempt",0)<s.started)return "本次运行尚无调用";if(!p.getBoolean("ok",false))return "上次调用失败";return System.currentTimeMillis()-p.getLong("last",0)<120000?"近 2 分钟调用成功":"本次已调用 · 空闲";}
}
