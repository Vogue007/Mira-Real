"""Create compatibility copies of the original weapon showcase GLBs.
Only embedded WebP images and their texture extension declarations are replaced.
Keep geometry, materials, UVs, sampler settings, animations and original models intact.
"""
import io
import json
import struct
import sys
from pathlib import Path
from PIL import Image

FILES = ("pistol.glb", "arms_m4.glb", "rifle.glb", "mpistol.glb", "smg.glb", "carbine.glb")
WEBP = "EXT_texture_webp"

def align4(data, pad=b"\0"):
    return data + pad * ((-len(data)) % 4)

def convert(src, dst):
    raw = src.read_bytes()
    magic, version, length = struct.unpack_from("<4sII", raw)
    assert magic == b"glTF" and version == 2 and length == len(raw), src
    count, kind = struct.unpack_from("<I4s", raw, 12)
    assert kind == b"JSON", src
    doc = json.loads(raw[20:20+count])
    start = 20+count
    binlen, kind = struct.unpack_from("<I4s", raw, start)
    assert kind == b"BIN\0" and doc["buffers"], src
    assert all(b.get("extensions", {}).get("EXT_meshopt_compression", {}).get("fallback") for b in doc["buffers"][1:]), src
    original = raw[start+8:start+8+binlen]
    data = bytearray(original)
    replaced = 0
    for image in doc.get("images", []):
        if image.get("mimeType") != "image/webp":
            continue
        view = doc["bufferViews"][image["bufferView"]]
        assert view.get("buffer", 0) == 0 and not view.get("extensions"), src
        offset = view.get("byteOffset", 0)
        with Image.open(io.BytesIO(original[offset:offset+view["byteLength"]])) as image_data:
            image_data.load()
            encoded = io.BytesIO()
            image_data.save(encoded, format="PNG", compress_level=5)
            png = encoded.getvalue()
            # Exact decoded pixels, including alpha; never recolor or invent textures.
            with Image.open(io.BytesIO(png)) as check:
                assert check.size == image_data.size
                assert check.convert("RGBA").tobytes() == image_data.convert("RGBA").tobytes()
        data.extend(b"\0" * ((-len(data)) % 4))
        view["byteOffset"] = len(data)
        view["byteLength"] = len(png)
        data.extend(png)
        image["mimeType"] = "image/png"
        replaced += 1
    for tex in doc.get("textures", []):
        ext = tex.get("extensions", {})
        if WEBP in ext:
            tex["source"] = ext.pop(WEBP)["source"]
            if not ext:
                tex.pop("extensions", None)
    for name in ("extensionsUsed", "extensionsRequired"):
        if name in doc:
            doc[name] = [x for x in doc[name] if x != WEBP]
    for mat in doc.get("materials", []):
        base = mat.get("pbrMetallicRoughness", {}).get("baseColorTexture")
        if base:
            tex = doc["textures"][base["index"]]
            assert "source" in tex and doc["images"][tex["source"]]["mimeType"] != "image/webp", src
    data = align4(bytes(data))
    doc["buffers"][0]["byteLength"] = len(data)
    js = align4(json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode(), b" ")
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_bytes(struct.pack("<4sII", b"glTF", 2, 28+len(js)+len(data)) + struct.pack("<I4s",len(js),b"JSON") + js + struct.pack("<I4s",len(data),b"BIN\0") + data)
    print(f"{src.name}: {replaced} textures converted losslessly; {dst.stat().st_size:,} bytes")

if __name__ == "__main__":
    model_dir = Path(sys.argv[1])
    for name in FILES:
        convert(model_dir/name, model_dir/"showroom"/name)
