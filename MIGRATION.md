# xhs-workbench 迁移与续接指南

> 目的：当你换设备、重装系统，或换一个 AI 会话继续开发时，按本文档即可把环境、代码、部署全部续上，不用重新踩坑。

## 0. 一句话结论
本项目是一个 **Expo（React Native）App「小红书博主工作台」**，三种运行方式：
- **Web 预览 / 公网分享**：`expo export -p web` 导出静态产物 → CloudStudio 部署，拿到固定公网链接（手机/电脑都能开）。
- **本机 Web 调试**：`npx expo start --web`（局域网，IDE 内置浏览器看）。
- **原生 App 真机调试**：打 dev-build APK + 本机 `expo start --host tunnel`（手机扫码）。

---

## 1. 关键路径（换设备第一件事：确认这些）
| 项 | 路径 / 值 |
|---|---|
| 项目真实目录 | `C:/Users/86175/WorkBuddy/2026-08-17-15-32-27/xhs-workbench` |
| 便捷短路径 junction | `C:/xhs` → 指向上面真实目录（Windows 长路径 + 中文路径会让 gradle/npm 在 junction 上 EPERM，故建了短别名；实际写文件用真实路径最稳）|
| Git 仓库 | `Schilings/xhs-workbench`（已推到 GitHub）|
| EAS 项目 | account `schilings`，projectId `200c2584-6a96-4163-b24a-d0843464199c` |
| CloudStudio 已发布（legacy） | 旧分享链接 `https://3061691715f44f60a6314511ecaf2a12.sh2.agentos-app.net`（平台早期域名 `sh2.agentos-app.net`，当前部署工具已不再管理/无法热更新此链接）|
| CloudStudio 部署（当前） | 内置 `workbuddy_cloudstudio_deploy` 每次新建工作区、走 `app.workbuddy.link` 域名，例：`https://<sandboxId>.app.workbuddy.link`；**每次重部署链接都会变**，不再固定 |
| Node | 22.12.0（`C:/Users/86175/.workbuddy/binaries/node/versions/22.12.0`），需在 PATH |
| Git | PortableGit（`C:/Users/86175/.workbuddy/binaries/PortableGit/versions/1.2.0/mingw64/bin`）需在 PATH |
| JDK | 17（`C:/Users/86175/jdk17/jdk-17.0.20+8`），JAVA_HOME 指它 |
| Android SDK | `C:/Users/86175/AppData/Local/Android/Sdk`，ANDROID_HOME / ANDROID_SDK_ROOT 指它 |
| npm 镜像 | registry.npmmirror.com（国内；配 `C:/Users/86175/AppData/Local/Temp/npmcache` 作缓存躲 EPERM）|

---

## 2. 换设备 / 新会话的续接步骤

1. **拉代码**（若在 WorkBuddy 里，目录已存在；新设备则 `git clone`）：
   ```
   git clone https://github.com/Schilings/xhs-workbench
   cd xhs-workbench
   ```
2. **装依赖**（最易踩雷的一步）：
   - 首选普通 `npm install`（本机有 PATH 时直接成功）。
   - 若报 `EPERM`（junction 目录文件搬移被拦）→ 见第 4 节「依赖安装兜底」。
3. **本地看效果**：`npx expo start --web`（IDE 内置浏览器预览）。
4. **发公网**：见第 3 节。
5. **原生联调**：见第 5 节（需要安卓 SDK、AEHD 驱动）。

---

## 3. 公网分享 / 部署（CloudStudio）
Web 是纯前端静态产物，可部署到 CloudStudio 拿固定公网链接。

```bash
# 1) 导出静态产物（⚠️ 不要加 --no-sourcemaps，本版本 expo export 不支持该参数）
npx expo export -p web --output-dir dist

# 2) 用 WorkBuddy 内置部署能力把 dist/ 发布，拿到分享链接
#    （在 WorkBuddy 里直接说「部署 dist 到 CloudStudio」即可，或调用对应工具）
```
- 部署后链接示例：`https://<sandboxId>.app.workbuddy.link`（当前域名；早期为 `sh2.agentos-app.net`，已废弃）
- ⚠️ **重要（2026-08-22 修正）**：当前内置部署工具 `workbuddy_cloudstudio_deploy` **每次部署都会新建工作区并生成新链接**，旧文档说的「链接固定/热更新保持 URL 不变」已不成立。若需要链接尽量稳定，只能尽量少重部署、并且把最新链接同步给分享对象。
- 已建立自动化 `automation-1787325155886`（每日自动：export + 部署）——注意它同样每次生成新链接。

---

## 4. 依赖安装兜底（junction / EPERM 处理）
症状：`npm install` 卡死或报 `EPERM`，多发生在 `C:/xhs`（junction）上做文件搬移时。

- **判定**：`node -e "require('fs').writeFileSync('node_modules/_p.txt','x')"` 能写 → node 可写 node_modules，只是 npm 缓存/trash 锁问题。
- **解法 A**（推荐）：用可写缓存目录 + 镜像源：
  ```
  npm install <pkg> --cache "C:/Users/86175/AppData/Local/Temp/npmcache" --registry https://registry.npmmirror.com
  ```
- **解法 B**（缓存仍失败）：下载 tarball 手动解压，绕过 npm 的 trash 步骤：
  ```
  TGZ=$(npm pack <pkg> --registry https://registry.npmmirror.com --cache "C:/Users/86175/AppData/Local/Temp/npmcache")
  mkdir -p node_modules/<pkg>
  tar -xzf "$TGZ" -C node_modules/<pkg> --strip-components=1
  rm -f "$TGZ"
  ```
  已用此法补齐：`@expo/vector-icons`、`expo-font`（Web 编译必须，否则 Web bundle 报 500）。
- 装完记得把依赖写回 `package.json`（手动装不会自动写）。

---

## 5. 原生 App（dev-build / 真机）
- **本机可用**：`npx expo start --host tunnel` 生成 `https://xxxx.exp.direct`，手机扫码即连，免防火墙/局域网。
- **沙箱不行**：WorkBuddy 沙箱出口会掐隧道（`session closed`），无法从沙箱生成公网隧道；但本机运行正常。
- **dev-build APK**：`package.json` 已含 `expo-dev-client@57.0.14`。EAS 构建用 `EAS_NO_VCS=1 eas build --profile development --platform android`（沙箱里 git 打包会挂死，必须加 `EAS_NO_VCS=1` 直接 tar 目录）。

---

## 6. AI / 新会话续接要点（给下一个 AI）
- 项目已集成：结构化高危词库 `src/data/builtinBannedWords.js` + `src/data/bannedWords.json`、检测页（`src/screens/WritingScreen.js` 的 `CheckTab`），含分类/风险等级/内联高亮/替换建议。
- 若 `package.json` 缺 `@expo/vector-icons` / `expo-font`，Web 会报 500，按第 4 节补。
- 改完代码要对外可见：先 `expo export -p web` 再部署（不要用 `--no-sourcemaps`）。
- 当前未提交：`@expo/vector-icons`、`expo-font` 已写入 package.json，建议提交。
- 历史坑记录见 `.workbuddy/memory/2026-08-17.md ~ 2026-08-19.md`。

---

## 7. 风险与未决
- CloudStudio 每次重部署可能换新链接；如需绝对固定，建议保留当前部署。
- 原生构建仍在「本机 tunnel / EAS」两条路，沙箱无法替代本机。
- GitHub 旧 token（`ghp_e6Iuc...`、`ghp_ZneNN...`）已泄露，需在 GitHub Settings → Tokens 撤销。
