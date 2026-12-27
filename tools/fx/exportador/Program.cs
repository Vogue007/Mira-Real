using System; using System.IO;
class P { static int Main(string[] a) {
  Effekseer.Core.OnOutputMessage += s => Console.Error.WriteLine("MSG " + s);
  Effekseer.Core.Initialize("en");
  for (int i = 0; i + 1 < a.Length; i += 2) {
    if (!Effekseer.Core.LoadFrom(Path.GetFullPath(a[i]))) { Console.Error.WriteLine("load failed " + a[i]); return 1; }
    var e = new Effekseer.Binary.Exporter(); var b = e.Export(Effekseer.Core.Root, 1f); File.WriteAllBytes(a[i+1], b);
    Console.WriteLine(a[i+1] + " " + b.Length + " tex: " + string.Join(",", e.UsedTextures)); }
  return 0; } }
