"""
SmartExtractor - 对话框组件
密码库管理对话框、设置对话框。
"""
import os

from PyQt5.QtWidgets import (
    QDialog, QVBoxLayout, QHBoxLayout, QPushButton, QListWidget,
    QListWidgetItem, QLineEdit, QLabel, QFileDialog, QMessageBox,
    QGroupBox, QFormLayout, QSpinBox, QComboBox, QCheckBox,
    QDialogButtonBox, QInputDialog, QWidget,
)
from PyQt5.QtCore import Qt


class PasswordDialog(QDialog):
    """密码库管理对话框"""

    def __init__(self, password_manager, parent=None):
        super().__init__(parent)
        self._pm = password_manager
        self.setWindowTitle("密码库管理")
        self.setMinimumSize(500, 400)
        self._setup_ui()
        self._load_passwords()

    def _setup_ui(self):
        layout = QVBoxLayout(self)

        # 顶部：添加密码区域
        add_group = QGroupBox("添加密码")
        add_layout = QHBoxLayout()
        self._pw_input = QLineEdit()
        self._pw_input.setPlaceholderText("输入密码后按回车添加...")
        self._pw_input.returnPressed.connect(self._add_password)
        add_btn = QPushButton("添加")
        add_btn.clicked.connect(self._add_password)
        add_layout.addWidget(self._pw_input, 1)
        add_layout.addWidget(add_btn)
        add_group.setLayout(add_layout)
        layout.addWidget(add_group)

        # 密码列表
        list_label = QLabel(f"密码列表（共 {self._pm.count()} 个）：")
        layout.addWidget(list_label)
        self._list_label = list_label

        self._list_widget = QListWidget()
        self._list_widget.setSelectionMode(QListWidget.ExtendedSelection)
        layout.addWidget(self._list_widget, 1)

        # 操作按钮
        btn_layout = QHBoxLayout()
        remove_btn = QPushButton("删除选中")
        remove_btn.clicked.connect(self._remove_selected)
        clear_btn = QPushButton("清空全部")
        clear_btn.clicked.connect(self._clear_all)
        edit_btn = QPushButton("编辑选中")
        edit_btn.clicked.connect(self._edit_selected)

        import_btn = QPushButton("从文件导入...")
        import_btn.clicked.connect(self._import_from_file)
        export_btn = QPushButton("导出到文件...")
        export_btn.clicked.connect(self._export_to_file)

        btn_layout.addWidget(remove_btn)
        btn_layout.addWidget(clear_btn)
        btn_layout.addWidget(edit_btn)
        btn_layout.addStretch()
        btn_layout.addWidget(import_btn)
        btn_layout.addWidget(export_btn)
        layout.addLayout(btn_layout)

        # 关闭按钮
        close_btn = QPushButton("关闭")
        close_btn.clicked.connect(self.accept)
        layout.addWidget(close_btn)

    def _load_passwords(self):
        """加载密码列表"""
        self._list_widget.clear()
        for pw in self._pm.get_passwords():
            item = QListWidgetItem(pw)
            self._list_widget.addItem(item)
        self._list_label.setText(f"密码列表（共 {self._pm.count()} 个）：")

    def _add_password(self):
        """添加密码"""
        pw = self._pw_input.text().strip()
        if pw:
            if self._pm.add_password(pw):
                self._pw_input.clear()
                self._load_passwords()
            else:
                QMessageBox.information(self, "提示", "密码已存在或为空。")
        self._pw_input.setFocus()

    def _remove_selected(self):
        """删除选中的密码"""
        selected = self._list_widget.selectedItems()
        if not selected:
            return
        if QMessageBox.question(
            self, "确认", f"确定要删除选中的 {len(selected)} 个密码吗？",
            QMessageBox.Yes | QMessageBox.No
        ) == QMessageBox.Yes:
            for item in selected:
                self._pm.remove_password(item.text())
            self._load_passwords()

    def _clear_all(self):
        """清空所有密码"""
        if self._pm.count() == 0:
            return
        if QMessageBox.question(
            self, "确认", f"确定要清空全部 {self._pm.count()} 个密码吗？此操作不可撤销。",
            QMessageBox.Yes | QMessageBox.No
        ) == QMessageBox.Yes:
            self._pm.clear_all()
            self._load_passwords()

    def _edit_selected(self):
        """编辑选中的密码"""
        selected = self._list_widget.selectedItems()
        if len(selected) != 1:
            QMessageBox.information(self, "提示", "请选中一个密码进行编辑。")
            return
        old_pw = selected[0].text()
        new_pw, ok = QInputDialog.getText(
            self, "编辑密码", "修改密码：", text=old_pw
        )
        if ok and new_pw.strip() and new_pw.strip() != old_pw:
            self._pm.update_password(old_pw, new_pw.strip())
            self._load_passwords()

    def _import_from_file(self):
        """从文本文件导入密码"""
        file_path, _ = QFileDialog.getOpenFileName(
            self, "选择密码文件", "", "文本文件 (*.txt);;所有文件 (*.*)"
        )
        if file_path:
            count = self._pm.import_from_file(file_path)
            QMessageBox.information(
                self, "导入完成", f"成功导入了 {count} 个新密码。"
            )
            self._load_passwords()

    def _export_to_file(self):
        """导出密码到文本文件"""
        if self._pm.count() == 0:
            QMessageBox.information(self, "提示", "密码库为空，无需导出。")
            return
        file_path, _ = QFileDialog.getSaveFileName(
            self, "导出密码", "passwords.txt", "文本文件 (*.txt)"
        )
        if file_path:
            count = self._pm.export_to_file(file_path)
            if count >= 0:
                QMessageBox.information(
                    self, "导出完成", f"成功导出 {count} 个密码到文件。"
                )
            else:
                QMessageBox.warning(self, "导出失败", "导出密码时发生错误。")


class SettingsDialog(QDialog):
    """设置对话框"""

    def __init__(self, config_manager, parent=None):
        super().__init__(parent)
        self._config = config_manager
        self.setWindowTitle("设置")
        self.setMinimumWidth(450)
        self._setup_ui()
        self._load_settings()

    def _setup_ui(self):
        layout = QVBoxLayout(self)

        # 解压设置
        extract_group = QGroupBox("解压设置")
        form = QFormLayout()

        # 解压目标目录
        dir_layout = QHBoxLayout()
        self._target_dir_edit = QLineEdit()
        self._target_dir_edit.setPlaceholderText("留空则使用压缩包所在目录")
        target_browse_btn = QPushButton("浏览...")
        target_browse_btn.clicked.connect(self._browse_target_dir)
        dir_layout.addWidget(self._target_dir_edit, 1)
        dir_layout.addWidget(target_browse_btn)
        form.addRow("默认解压目录：", dir_layout)

        # 问题文件夹
        failed_layout = QHBoxLayout()
        self._failed_dir_edit = QLineEdit()
        self._failed_dir_edit.setPlaceholderText("留空则使用 __Failed__ 子目录")
        failed_browse_btn = QPushButton("浏览...")
        failed_browse_btn.clicked.connect(self._browse_failed_dir)
        failed_layout.addWidget(self._failed_dir_edit, 1)
        failed_layout.addWidget(failed_browse_btn)
        form.addRow("问题文件夹：", failed_layout)

        extract_group.setLayout(form)
        layout.addWidget(extract_group)

        # 处理设置
        process_group = QGroupBox("处理设置")
        pform = QFormLayout()

        self._parallel_spin = QSpinBox()
        self._parallel_spin.setRange(1, 32)
        self._parallel_spin.setToolTip("同时解压的任务数量")
        pform.addRow("并行任务数：", self._parallel_spin)

        self._sort_combo = QComboBox()
        self._sort_combo.addItem("修改时间（早→晚）", "mtime")
        self._sort_combo.addItem("创建时间（早→晚）", "ctime")
        self._sort_combo.addItem("文件名（A→Z）", "name")
        pform.addRow("排序方式：", self._sort_combo)

        process_group.setLayout(pform)
        layout.addWidget(process_group)

        # 完成设置
        finish_group = QGroupBox("完成后操作")
        fform = QFormLayout()

        self._shutdown_combo = QComboBox()
        self._shutdown_combo.addItem("无操作", "none")
        self._shutdown_combo.addItem("自动关机", "shutdown")
        self._shutdown_combo.addItem("自动休眠", "hibernate")
        fform.addRow("完成后：", self._shutdown_combo)

        self._shutdown_countdown_spin = QSpinBox()
        self._shutdown_countdown_spin.setRange(10, 300)
        self._shutdown_countdown_spin.setSuffix(" 秒")
        fform.addRow("关机倒计时：", self._shutdown_countdown_spin)

        finish_group.setLayout(fform)
        layout.addWidget(finish_group)

        # 日志设置
        log_group = QGroupBox("日志设置")
        lform = QFormLayout()

        self._mask_pw_check = QCheckBox("日志中脱敏密码（显示为 ***）")
        lform.addRow(self._mask_pw_check)

        log_group.setLayout(lform)
        layout.addWidget(log_group)

        # 按钮
        btn_box = QDialogButtonBox(QDialogButtonBox.Ok | QDialogButtonBox.Cancel)
        btn_box.accepted.connect(self._save_settings)
        btn_box.rejected.connect(self.reject)
        layout.addWidget(btn_box)

    def _load_settings(self):
        """加载当前设置"""
        self._target_dir_edit.setText(self._config.get("extract_target_dir", ""))
        self._failed_dir_edit.setText(self._config.get("failed_dir", ""))

        pc = self._config.get_parallel_count()
        self._parallel_spin.setValue(pc)

        sm = self._config.get("sort_mode", "mtime")
        for i in range(self._sort_combo.count()):
            if self._sort_combo.itemData(i) == sm:
                self._sort_combo.setCurrentIndex(i)
                break

        sd = self._config.get("auto_shutdown", "none")
        for i in range(self._shutdown_combo.count()):
            if self._shutdown_combo.itemData(i) == sd:
                self._shutdown_combo.setCurrentIndex(i)
                break

        self._shutdown_countdown_spin.setValue(self._config.get("shutdown_countdown", 60))
        self._mask_pw_check.setChecked(self._config.get("log_mask_passwords", True))

    def _save_settings(self):
        """保存设置"""
        self._config.set_batch({
            "extract_target_dir": self._target_dir_edit.text(),
            "failed_dir": self._failed_dir_edit.text(),
            "parallel_count": self._parallel_spin.value(),
            "sort_mode": self._sort_combo.currentData(),
            "shutdown_countdown": self._shutdown_countdown_spin.value(),
            "auto_shutdown": self._shutdown_combo.currentData(),
            "log_mask_passwords": self._mask_pw_check.isChecked(),
        })
        self.accept()

    def _browse_target_dir(self):
        """浏览解压目标目录"""
        d = QFileDialog.getExistingDirectory(self, "选择解压目标目录")
        if d:
            self._target_dir_edit.setText(d)

    def _browse_failed_dir(self):
        """浏览问题文件夹"""
        d = QFileDialog.getExistingDirectory(self, "选择问题文件夹")
        if d:
            self._failed_dir_edit.setText(d)
