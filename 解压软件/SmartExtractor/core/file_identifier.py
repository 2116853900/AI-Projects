"""
SmartExtractor - 文件格式识别器
基于文件头魔数（Magic Number）识别压缩文件真实格式，不依赖扩展名。
"""
import os
import struct
from typing import Optional

from .utils import HEADER_READ_SIZE, TAR_BLOCK_SIZE


# 魔数签名映射: (offset, bytes_hex, format_name, extensions)
MAGIC_SIGNATURES = [
    # ZIP 及其变体
    (0, "504B0304", "ZIP", [".zip", ".jar", ".apk", ".docx", ".xlsx", ".pptx", ".epub"]),
    (0, "504B0506", "ZIP", [".zip"]),  # 空ZIP
    (0, "504B0708", "ZIP", [".zip"]),  # 跨卷ZIP

    # RAR
    (0, "526172211A0700", "RAR", [".rar"]),
    (0, "526172211A070100", "RAR5", [".rar"]),

    # 7z
    (0, "377ABCAF271C", "7Z", [".7z"]),

    # GZ (gzip)
    (0, "1F8B08", "GZ", [".gz", ".tgz"]),
    (0, "1F8B", "GZ", [".gz"]),

    # BZ2 (bzip2)
    (0, "425A68", "BZ2", [".bz2", ".tbz2"]),

    # XZ
    (0, "FD377A585A00", "XZ", [".xz", ".txz"]),

    # Z (compress - LZW)
    (0, "1F9D", "Z", [".Z"]),
    (0, "1FA0", "Z", [".Z"]),

    # ARJ
    (0, "60EA", "ARJ", [".arj"]),

    # CAB (Microsoft Cabinet)
    (0, "4D534346", "CAB", [".cab"]),

    # ISO 9660
    (32769, "4344303031", "ISO", [".iso"]),

    # LZH / LHA
    (2, "2D6C68", "LZH", [".lzh", ".lha"]),

    # Zstandard
    (0, "28B52FFD", "ZSTD", [".zst", ".zstd"]),

    # WIM (Windows Imaging)
    (0, "4D5357494D", "WIM", [".wim"]),

    # UDF (Universal Disk Format) - often in ISO files
    (32768, "014344303031", "UDF", [".iso"]),

    # TAR - 检测方式：512字节偏移处为ustar签名
    # TAR没有固定文件头魔数，通过ustar签名检测
]


def identify_format(file_path: str) -> tuple[str, str]:
    """
    识别文件的真实压缩格式。
    
    Returns:
        (format_name, description)
        例如: ("ZIP", "ZIP Archive")
        如果无法识别返回: ("UNKNOWN", "Unknown Format")
    """
    if not os.path.exists(file_path):
        return ("UNKNOWN", "File not found")

    if not os.path.isfile(file_path):
        return ("UNKNOWN", "Not a regular file")

    file_size = os.path.getsize(file_path)
    if file_size == 0:
        return ("UNKNOWN", "Empty file")

    try:
        with open(file_path, 'rb') as f:
            # 读取前 64KB 用于魔数检测
            header = f.read(HEADER_READ_SIZE)

        if len(header) < 4:
            return ("UNKNOWN", "File too small")

        # 检查已知魔数
        for offset, hex_sig, fmt_name, exts in MAGIC_SIGNATURES:
            sig_bytes = bytes.fromhex(hex_sig)
            sig_len = len(sig_bytes)
            if offset + sig_len <= len(header):
                if header[offset:offset + sig_len] == sig_bytes:
                    return (fmt_name, f"{fmt_name} Archive")

        # 检查 TAR (ustar 格式)
        if is_tar(header, file_size):
            return ("TAR", "TAR Archive")

        # 检查 Zstandard skippable frame
        if is_zstd_skippable(header):
            return ("ZSTD", "Zstandard Archive")

        # 尝试通过扩展名猜测
        ext = os.path.splitext(file_path)[1].lower()
        ext_map = {
            ".zip": "ZIP", ".rar": "RAR", ".7z": "7Z",
            ".tar": "TAR", ".gz": "GZ", ".tgz": "GZ",
            ".bz2": "BZ2", ".tbz2": "BZ2", ".xz": "XZ",
            ".txz": "XZ", ".z": "Z", ".arj": "ARJ",
            ".cab": "CAB", ".iso": "ISO", ".lzh": "LZH",
            ".lha": "LZH", ".zst": "ZSTD", ".zstd": "ZSTD",
            ".wim": "WIM",
        }
        if ext in ext_map:
            return (ext_map[ext], f"Guessed {ext_map[ext]} by extension")

        return ("UNKNOWN", "Unknown Format")

    except (IOError, PermissionError) as e:
        return ("ERROR", f"Cannot read file: {e}")
    except Exception as e:
        return ("ERROR", f"Identification error: {e}")


def is_tar(header: bytes, file_size: int) -> bool:
    """检测 TAR 格式"""
    if file_size < 512:
        return False
    # 标准 tar 在偏移 257 处有 "ustar" 或 "ustar\0"
    if len(header) >= 265:
        magic = header[257:262]
        if magic == b"ustar":
            return True
    # POSIX tar 在偏移 257 处有 "ustar\000"  
    # GNU tar 有时用 "ustar  \0"
    # 某些旧格式在偏移 257 有 "gid=..." 之类的，跳过
    # 也可检查 checksum 字段有效性
    try:
        chksum = header[148:156]
        # 跳过全是空字节的块
        if chksum.strip(b'\x00') == b'':
            return False
        # 尝试解析 checksum（八进制）
        chksum_str = chksum.rstrip(b'\x00').rstrip(b' ').decode('ascii', errors='ignore')
        if chksum_str:
            int(chksum_str, 8)
            # 如果 checksum 有效，很可能是 tar
            return True
    except (ValueError, IndexError):
        pass
    return False


def is_zstd_skippable(header: bytes) -> bool:
    """检测 Zstandard skippable frame"""
    if len(header) >= 4:
        magic = struct.unpack('<I', header[:4])[0]
        # Zstd skippable frame: magic number 0x184D2A50 to 0x184D2A5F
        if 0x184D2A50 <= magic <= 0x184D2A5F:
            return True
    return False


def is_split_volume(file_path: str) -> Optional[tuple[str, str, int]]:
    """
    检测是否为分卷压缩的一部分。
    
    Returns:
        (base_name, pattern_type, volume_number) 或 None
        pattern_type: 'rar' (part1.rar, part2.rar...) 或 '7z' (.7z.001, .7z.002...)
    """
    import re

    basename = os.path.basename(file_path)
    dirname = os.path.dirname(file_path)

    # RAR分卷: name.part1.rar, name.part2.rar, name.r01, name.r02...
    rar_part = re.match(r'^(.+)\.part(\d+)\.rar$', basename, re.IGNORECASE)
    if rar_part:
        base = rar_part.group(1)
        vol = int(rar_part.group(2))
        return (os.path.join(dirname, f"{base}.rar"), "rar", vol)

    rar_vol = re.match(r'^(.+)\.r(\d{2})$', basename, re.IGNORECASE)
    if rar_vol and rar_vol.group(2) != "ar":  # 排除 .rar
        base = rar_vol.group(1)
        vol = int(rar_vol.group(2))
        return (os.path.join(dirname, f"{base}.rar"), "rar_r", vol)

    # 7z分卷: name.7z.001, name.7z.002...
    sevenz_vol = re.match(r'^(.+)\.7z\.(\d{3})$', basename, re.IGNORECASE)
    if sevenz_vol:
        base = sevenz_vol.group(1)
        vol = int(sevenz_vol.group(2))
        return (os.path.join(dirname, f"{base}.7z"), "7z", vol)

    # ZIP分卷: name.zip.001, name.z01...
    zip_vol = re.match(r'^(.+)\.z(ip|ipx)\.(\d{3})$', basename, re.IGNORECASE)
    if zip_vol:
        base = zip_vol.group(1)
        vol = int(zip_vol.group(3))
        return (os.path.join(dirname, f"{base}.zip"), "zip", vol)

    return None


def get_first_volume(file_path: str) -> str:
    """获取分卷压缩的第一个卷路径"""
    vol_info = is_split_volume(file_path)
    if vol_info:
        base_path, ptype, vol = vol_info
        if ptype == "rar":
            first = base_path[:-4] + ".part1.rar"
            r01 = base_path[:-4] + ".r00" if not os.path.exists(base_path[:-4] + ".rar") else base_path[:-4] + ".rar"
            if os.path.exists(first):
                return first
            if os.path.exists(r01):
                return r01
            if os.path.exists(base_path):
                return base_path
        elif ptype == "rar_r":
            first_rar = base_path[:-4] + ".rar"
            if os.path.exists(first_rar):
                return first_rar
            r00 = base_path[:-4] + ".r00"
            if os.path.exists(r00):
                return r00
        elif ptype == "7z":
            first = base_path + ".7z.001"
            if os.path.exists(first):
                return first
            if os.path.exists(base_path + ".7z"):
                return base_path + ".7z"
        elif ptype == "zip":
            first = base_path + ".zip.001"
            z01 = base_path + ".z01"
            if os.path.exists(first):
                return first
            if os.path.exists(z01):
                return z01
            if os.path.exists(base_path + ".zip"):
                return base_path + ".zip"
    return file_path


def get_all_volumes(first_volume: str) -> list[str]:
    """获取分卷压缩的所有卷文件路径"""
    import glob
    import re

    dirname = os.path.dirname(first_volume)
    basename = os.path.basename(first_volume)

    volumes = [first_volume]

    # 检测类型
    if re.match(r'.+\.part1\.rar$', basename, re.IGNORECASE):
        base = basename[:-10]  # 去掉 .part1.rar
        pattern = os.path.join(dirname, f"{base}.part*.rar")
        vols = sorted(glob.glob(pattern), key=lambda x: int(m.group(1)) if (m := re.search(r'part(\d+)', x, re.I)) else 0)
        pattern2 = os.path.join(dirname, f"{base}.r*")
        for f in sorted(glob.glob(pattern2)):
            if f not in vols and re.search(r'\.r\d{2}$', f):
                vols.append(f)
        return vols

    if re.match(r'.+\.7z\.001$', basename, re.IGNORECASE):
        base = basename[:-7]  # 去掉 .7z.001
        pattern = os.path.join(dirname, f"{base}.7z.*")
        vols = sorted(glob.glob(pattern))
        return vols

    if re.match(r'.+\.zip\.001$', basename, re.IGNORECASE):
        base = basename[:-8]
        pattern = os.path.join(dirname, f"{base}.zip.*")
        zip_vols = sorted(glob.glob(pattern))
        pattern2 = os.path.join(dirname, f"{base}.z*")
        for f in sorted(glob.glob(pattern2)):
            if f not in zip_vols and re.search(r'\.z\d{2,3}$', f):
                zip_vols.append(f)
        return zip_vols

    return volumes
