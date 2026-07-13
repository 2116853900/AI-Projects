"""
SmartExtractor - 密码库管理器
管理解压密码的增删改查、导入导出。
密码使用 AES-GCM 加密存储，密钥通过 PBKDF2 从机器标识派生。
"""
import base64
import hashlib
import json
import os
import platform
import secrets
import struct
from typing import Optional

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes


def _derive_encryption_key() -> bytes:
    """从机器标识派生加密密钥"""
    machine_id = platform.node() + platform.machine() + platform.processor()
    salt = hashlib.sha256(machine_id.encode()).digest()[:16]
    kdf = PBKDF2HMAC(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        iterations=600000,
    )
    return kdf.derive(machine_id.encode())


class PasswordManager:
    """密码库管理器（加密存储）"""

    _ENCRYPTION_KEY = _derive_encryption_key()

    def __init__(self):
        self._passwords: list[str] = []
        self._password_file = self._get_password_file_path()
        self.load()

    @staticmethod
    def _get_password_file_path() -> str:
        """获取密码库文件路径"""
        from .utils import get_config_dir
        return os.path.join(get_config_dir(), "passwords.enc")

    def _encrypt(self, data: str) -> bytes:
        """AES-GCM 加密"""
        nonce = secrets.token_bytes(12)
        aesgcm = AESGCM(self._ENCRYPTION_KEY)
        ciphertext = aesgcm.encrypt(nonce, data.encode('utf-8'), None)
        return nonce + ciphertext

    def _decrypt(self, encrypted: bytes) -> str:
        """AES-GCM 解密"""
        nonce = encrypted[:12]
        ciphertext = encrypted[12:]
        aesgcm = AESGCM(self._ENCRYPTION_KEY)
        return aesgcm.decrypt(nonce, ciphertext, None).decode('utf-8')

    def load(self) -> None:
        """从文件加载密码库"""
        try:
            if os.path.exists(self._password_file):
                with open(self._password_file, 'rb') as f:
                    encrypted = f.read()
                if encrypted:
                    data = json.loads(self._decrypt(encrypted))
                    self._passwords = data.get("passwords", [])
        except (json.JSONDecodeError, IOError, Exception):
            self._passwords = []

    def save(self) -> None:
        """保存密码库到加密文件"""
        from .utils import atomic_write_json
        os.makedirs(os.path.dirname(self._password_file), exist_ok=True)
        encrypted = self._encrypt(json.dumps({"passwords": self._passwords}))
        # Write encrypted data atomically
        tmp_path = self._password_file + ".tmp"
        try:
            with open(tmp_path, 'wb') as f:
                f.write(encrypted)
            os.replace(tmp_path, self._password_file)
        except IOError:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)

    def get_passwords(self) -> list[str]:
        """获取所有密码（返回副本）"""
        return list(self._passwords)

    def add_password(self, password: str) -> bool:
        """添加密码（去重）"""
        if password and password not in self._passwords:
            self._passwords.append(password)
            self.save()
            return True
        return False

    def remove_password(self, password: str) -> bool:
        """删除密码"""
        if password in self._passwords:
            self._passwords.remove(password)
            self.save()
            return True
        return False

    def remove_passwords(self, passwords: list[str]) -> int:
        """批量删除密码，返回删除数量"""
        count = 0
        for p in passwords:
            if p in self._passwords:
                self._passwords.remove(p)
                count += 1
        if count > 0:
            self.save()
        return count

    def clear_all(self) -> None:
        """清空所有密码"""
        self._passwords.clear()
        self.save()

    def count(self) -> int:
        """密码数量"""
        return len(self._passwords)

    def import_from_file(self, file_path: str) -> int:
        """从文本文件导入密码（每行一个），返回导入数量"""
        if not os.path.exists(file_path):
            return 0
        try:
            with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                lines = f.readlines()
        except IOError:
            return 0

        added = 0
        for line in lines:
            pw = line.strip()
            if pw and pw not in self._passwords:
                self._passwords.append(pw)
                added += 1
        if added > 0:
            self.save()
        return added

    def export_to_file(self, file_path: str) -> int:
        """导出密码到文本文件，返回导出的密码数量"""
        try:
            with open(file_path, 'w', encoding='utf-8') as f:
                for pw in self._passwords:
                    f.write(pw + "\n")
            return len(self._passwords)
        except IOError:
            return -1

    def update_password(self, old_password: str, new_password: str) -> bool:
        """更新密码"""
        if not new_password or not new_password.strip():
            return False
        if old_password in self._passwords and new_password not in self._passwords:
            idx = self._passwords.index(old_password)
            self._passwords[idx] = new_password
            self.save()
            return True
        return False
