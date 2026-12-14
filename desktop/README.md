# ASCII Frog

一个完全离线的 Windows 图片转字符画程序。照片只在本机处理，不会上传。

在线版与项目主页：<https://github.com/linlvbenjiaquan/ascii-frog>

## 使用

双击 `release\ASCII-Frog-win32-x64\ASCII Frog.exe`，或者桌面的 `ASCII Frog` 快捷方式。

1. 选择图片，或直接把图片拖入预览区。
2. 调整字符密度、亮度、对比度和字符集。
3. 选择保留原图颜色，或输出黄绿色单色字符。
4. 导出单文件彩色 HTML，或纯 ASCII TXT。

HTML 导出会保留字符颜色，并使用系统等宽字体，不需要网络。TXT 导出只包含 ASCII 字符。

## 技术参考

项目的实现参考了 TLK ASCII、ASCII-GEN、char-dust 和 image-to-ascii 的公开设计，
未复制不兼容许可证的代码。完整致谢和 AI 协作说明见 GitHub 仓库 README。

## 开发与测试

```powershell
npm install
npm test
npm start
```

重新生成 Windows 程序：

```powershell
npm run package
```

打包使用 `@electron/packager`，输出位于 `release/`。
