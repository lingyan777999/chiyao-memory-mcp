package top.bygxsj.ysjy;
import android.content.*;
import android.os.*;
import java.util.concurrent.*;
import java.net.*;
import java.io.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;
class Extract {
 static String eval(Memory m,String expression)throws Exception{
  String code;
  try(java.util.Scanner scan=new java.util.Scanner(m.getAssets().open("extract.js"),"UTF-8")){code=scan.useDelimiter("\\A").next();}
  CompletableFuture<String> f=new CompletableFuture<>();
  new Handler(Looper.getMainLooper()).post(()->{if(m.js!=null)m.js.evaluateJavascript("(function(){\n"+code+"\nreturn "+expression+";})()",f::complete);});
  return f.get(10,TimeUnit.SECONDS);
 }
 static JSONObject run(Memory m,String id,JSONObject row)throws Exception{
  SharedPreferences p=Book.prefs(m,id);
  String chunk=Local.obj("text",row.getString("text"),"timestamp",row.getLong("createdAt"),"memorySourceKey",row.getString("id"),"type","unknown").toString();
  JSONArray messages=new JSONArray(eval(m,"prepare("+chunk+")"));
  byte[] body=Local.obj("messages",messages,"model",p.getString("model",""),"stream",false).toString().getBytes("UTF-8");
  URL url=new URL(p.getString("url",""));if(!url.getProtocol().equals("https")||url.getUserInfo()!=null)throw new IOException();
  HttpsURLConnection conn=(HttpsURLConnection)url.openConnection();
  try{
   conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(12000);conn.setReadTimeout(65000);conn.setDoOutput(true);
   conn.setRequestProperty("Content-Type","application/json");conn.setRequestProperty("Authorization","Bearer "+p.getString("token",""));
   try(OutputStream os=conn.getOutputStream()){os.write(body);}
   if(conn.getResponseCode()!=200)throw new IOException();
   ByteArrayOutputStream data=new ByteArrayOutputStream();
   try(InputStream in=conn.getInputStream()){byte[] b=new byte[4096];int n;while((n=in.read(b))!=-1){if(data.size()+n>512000)throw new IOException();data.write(b,0,n);}}
   String result=new JSONObject(data.toString("UTF-8")).getJSONArray("choices").getJSONObject(0).getJSONObject("message").getString("content");
   return new JSONObject(eval(m,"verify("+JSONObject.quote(result)+","+chunk+")"));
  }finally{conn.disconnect();}
 }
}
