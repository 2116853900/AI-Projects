// SillyNovel 启动器 - 真正的 .exe 启动器
// 启动 release/SillyNovel/electron.exe,无需命令行窗口
using System;
using System.Diagnostics;
using System.IO;

class Launcher
{
    static void Main()
    {
        try
        {
            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            string electronExe = Path.Combine(baseDir, "SillyNovel", "electron.exe");

            if (!File.Exists(electronExe))
            {
                System.Windows.Forms.MessageBox.Show(
                    "找不到应用主程序: " + electronExe + "\n请确认 SillyNovel 子目录存在。",
                    "SillyNovel 启动错误",
                    System.Windows.Forms.MessageBoxButtons.OK,
                    System.Windows.Forms.MessageBoxIcon.Error);
                return;
            }

            Process.Start(new ProcessStartInfo
            {
                FileName = electronExe,
                WorkingDirectory = Path.GetDirectoryName(electronExe),
                UseShellExecute = false
            });
        }
        catch (Exception ex)
        {
            System.Windows.Forms.MessageBox.Show(
                "启动失败: " + ex.Message,
                "SillyNovel 启动错误",
                System.Windows.Forms.MessageBoxButtons.OK,
                System.Windows.Forms.MessageBoxIcon.Error);
        }
    }
}
