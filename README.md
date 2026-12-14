# ASCII Frog

把一张照片转换成真正的 ASCII 字符画。

全部处理都在浏览器或本机完成，照片不会上传到服务器。

[在线使用](https://linlvbenjiaquan.github.io/ascii-frog/) ·
[字符奶蛙](https://linlvbenjiaquan.github.io/ascii-frog/frog/) ·
[下载 Windows 版](https://github.com/linlvbenjiaquan/ascii-frog/releases/latest/download/ASCII-Frog-v1.0.0-Windows-x64.zip)

![ASCII Frog 界面预览](docs/preview.png)

## 两种使用方式

### 1. 在线版

打开 [ASCII Frog](https://linlvbenjiaquan.github.io/ascii-frog/)，无需安装：

- 导入单张 JPG、PNG、WEBP、GIF 或 BMP 图片
- 调整字符密度、亮度、对比度和 ASCII 字符集
- 保留照片颜色，或切换为黄绿色单色
- 自动清理纯色背景
- 导出单文件彩色 HTML
- 导出纯 ASCII TXT

照片只在访问者自己的浏览器中读取和处理。

### 2. Windows 桌面版

从 [Releases](https://github.com/linlvbenjiaquan/ascii-frog/releases/latest) 下载
`ASCII-Frog-v1.0.0-Windows-x64.zip`。

1. 完整解压压缩包。
2. 进入 `ASCII-Frog-win32-x64` 文件夹。
3. 双击 `ASCII Frog.exe`。

程序原生支持 Windows 10/11 x64。请勿只单独复制 `.exe`，因为它需要同目录下的
Electron 运行文件。

桌面版未进行商业代码签名，因此部分电脑首次运行时可能出现 Windows SmartScreen
提示。

## 字符奶蛙

项目还保留了一只完全由字符组成的动态奶蛙：

<https://linlvbenjiaquan.github.io/ascii-frog/frog/>

它使用预先采样的字符网格、颜色和明暗数据，在 Canvas 上绘制动画，并支持鼠标波纹。

## 工作原理

1. 使用 Canvas 将原图缩小到目标字符网格。
2. 读取每个格子的平均颜色和亮度。
3. 根据亮度选择 ASCII 字符的疏密。
4. 保留每个字符采样到的原图颜色。
5. 使用固定字符单元格输出预览和 HTML，避免字体造成宽高比失真。

HTML 导出包含真实字符、颜色和内联 CSS，不需要网络，也不会把原照片作为图片嵌入。
TXT 导出只包含 ASCII 字符。

## 隐私

- 无账号、无数据库、无上传接口
- 在线版的所有图像处理均在浏览器本地运行
- 桌面版的所有图像处理均在本机运行
- 导出的文件由用户自行选择保存位置

## 参考项目

这个项目在技术路线、交互设计和工程组织上参考了以下开源项目。
核心实现由本项目重新编写，没有直接复制不兼容许可证的代码。

| 项目 | 许可 | 参考内容 |
| --- | --- | --- |
| [Talkdedsec/tlk-ascii](https://github.com/Talkdedsec/tlk-ascii) | MIT | 字符网格、固定单元格 HTML 导出、离线处理和 Electron 桌面结构 |
| [Saganaki22/ASCII-GEN](https://github.com/Saganaki22/ASCII-GEN) | Apache-2.0 | Electron 桌面封装、实时预览与图片导入流程 |
| [YunYouJun/char-dust](https://github.com/YunYouJun/char-dust) | MIT | 图像亮度到字符映射的基础思路 |
| [IonicaBizau/image-to-ascii](https://github.com/IonicaBizau/image-to-ascii) | MIT | 字符尺寸、颜色和宽高比处理思路 |

## AI 辅助开发

本项目在 [OpenAI Codex](https://openai.com/codex/) 与 DeepSeek V4.1 的辅助下完成，
包括方案讨论、代码实现、调试、测试和文档整理。最终产品方向、验收和发布由项目作者决定。

AI 工具仅作为开发协作工具使用。本项目与 OpenAI、DeepSeek 及上述参考项目不存在官方隶属关系。

## 本地开发

在线版是无构建步骤的静态网站：

```powershell
python -m http.server 8123
```

然后打开 `http://127.0.0.1:8123/`。

Windows 桌面版的 Electron 源码位于 [`desktop/`](desktop/)，也可以直接从
Releases 下载已经打包好的便携版本。

## 许可

项目代码使用 [MIT License](LICENSE)。

`assets/frog-reference.png` 为演示用素材，不包含在代码的 MIT 许可内，详见
[NOTICE.md](NOTICE.md)。
