# 四渡赤水服务器迁移与回滚

适用于 Gitee `master` 的 Vue 3 + CesiumJS 静态站点。发布单元为完整的 `dist/` 内容。服务器无需 Node、数据库或常驻 Vite 服务。Git 推送与本服务器发布是两个独立操作。

**验证范围**：已在 Windows 上用提交 `23631ff` 构建。以下远端示例假定 Linux、SSH、GNU 工具和 Nginx，尚未在目标机验证。主机地址、端口、用户名和主机公钥指纹从运维取得，凭据通过安全渠道分发。不要将密码、私钥、令牌写入仓库、命令参数或发布包。

## 1. 先确认目标环境

在开发机 PowerShell 中运行。下文所有 PowerShell 命令在同一会话执行。首次连接先向运维核对 SSH 主机公钥指纹。

```powershell
$Server = Read-Host '服务器域名或 IP'
$Login = Read-Host 'SSH 用户名'
$Port = 22  # 如使用其他端口请修改
$Target = "$Login@$Server"
ssh -p $Port $Target
```

登录后在 Linux 上只读检查，确认系统、当前用户、可用空间、HTTP 服务与已有部署路径。

```sh
uname -s
id
df -h "$HOME"
command -v nginx
command -v sha256sum
command -v tar
ls -ld /srv/sidu /srv/sidu/current /srv/sidu/releases
```

请运维核实实际站点、域名、反代路径、TLS 终止位置和发布权限。如果是 Windows、容器托管或已有发布流水线，请沿用对应发布机制，不直接执行下文 Linux 切换命令。预留至少两个版本和临时压缩包的空间。

下文以专用目录 `/srv/sidu` 为例，`releases/` 存放版本，`current` 是指向活动版本的符号链接。首次部署由运维创建目录，授予发布用户写权限和 Web 服务账号只读及目录遍历权限。若已有同名普通目录，请停止切换，先确认备份与迁移安排。

## 2. 在开发机构建

在干净工作副本执行。建议使用 Node.js 22.12+ 和 npm，另需 OpenSSH 客户端和 tar。已有仓库可跳过 clone，进入仓库根目录。构建会清空本地 dist。

```powershell
git clone --branch master https://gitee.com/li-longzhou/sidu-chishui-cesium.git
if ($LASTEXITCODE) { throw '克隆失败' }
Set-Location sidu-chishui-cesium
git pull --ff-only origin master
if ($LASTEXITCODE -or (git status --porcelain)) { throw '请检查远端或工作区' }
npm ci
if ($LASTEXITCODE) { throw '依赖安装失败' }
npm run build
if ($LASTEXITCODE) { throw '构建失败' }
$Rev = git rev-parse --short=12 HEAD
$Release = "sidu-$Rev"
$Package = "$Release.tar.gz"
$Archive = Join-Path $env:TEMP $Package
tar.exe -czf $Archive -C dist .
if ($LASTEXITCODE) { throw '打包失败' }
$Digest = (Get-FileHash -Algorithm SHA256 $Archive).Hash.ToLowerInvariant()
"$Release  $Digest"
```

记录版本号和 SHA-256。确认压缩包根目录直接包含 index.html、static、assets、data、terrain、vendor。不要只传 JS，也不要上传源码、FILE、node_modules、原始 FABDEM TIFF 或开发机配置。若需离线部署，请在构建前检查天地图参考层配置，默认本地地形不依赖现代卫星服务。公开发布前确认底图、FABDEM 和音频的授权范围。

可在开发机运行 `python preview.py --port 4199 --no-browser`，访问 http://127.0.0.1:4199/ 检查。不要用 file:// 直接打开 HTML。检查后 Ctrl+C 停止。

## 3. 上传、校验、解包

在 PowerShell 中执行。scp 的端口选项为大写 P。上传到 SSH 用户主目录，避免把压缩包暴露在站点下。

```powershell
scp -P $Port $Archive "${Target}:$Package"
if ($LASTEXITCODE) { throw '上传失败' }
ssh -p $Port $Target
```

在 Linux 端执行以下命令，按提示粘贴上一步输出的版本名和摘要。重复发布同一版本时，先核实旧目录，不覆盖已有目录。

```sh
set -eu
base=/srv/sidu
printf '版本名（sidu- 加 12 位提交号）: '; read -r release
printf '%s\n' "$release" | grep -Eq '^sidu-[0-9a-f]{12}$'
printf 'SHA-256: '; read -r digest
printf '%s\n' "$digest" | grep -Eq '^[0-9a-f]{64}$'
archive="$HOME/$release.tar.gz"
printf '%s  %s\n' "$digest" "$archive" | sha256sum -c -
dest="$base/releases/$release"
umask 022
mkdir "$dest"
tar -xzf "$archive" --no-same-owner -C "$dest"
for f in index.html data/campaign.json data/scenes.json data/operations.json \
  terrain/catalog.json terrain/fabdem-core.bin assets/fabdem-core.webp \
  assets/chishui-relief.webp assets/audio/narration-3m34s.mp3 vendor/Cesium/Cesium.js
do
  test -s "$dest/$f" || { echo "缺失 $f"; exit 1; }
done
test -d "$dest/vendor/Cesium/Workers"
test -d "$dest/static"
```

## 4. 站点配置与切换

首次配置仅由运维执行。独立域名可将下列内容合入对应 Nginx server 块，保留已有域名、证书和访问控制。不要直接覆盖现有站点。若发布到子路径，例如 /sidu/，将静态目录映射到该前缀，并把 /sidu 重定向到 /sidu/。项目按页面所在目录解析资源。

```nginx
root /srv/sidu/current;
index index.html;
location / {
    try_files $uri $uri/ =404;
    add_header Cache-Control "no-cache";
}
```

确认 http 层已加载 mime.types，模块 JS、WASM、WebP、MP3 类型正确。不要让缺失文件返回 HTML。fabdem-core.bin 自带 gzip 差分数据，浏览器代码负责解压，按 application/octet-stream 发送，不手动设置 Content-Encoding: gzip。避免长期缓存无哈希的 JSON、地形和纹理。修改配置后由管理员先运行 nginx -t，通过后按服务器服务管理方式重载。

继续使用步骤 3 的 Linux 会话。以下切换要求 current 不存在或为符号链接，临时链接与 current 位于同一个文件系统。切换前将 previous 的值写入发布记录。

```sh
if [ -e "$base/current" ] && [ ! -L "$base/current" ]; then
  echo 'current 不是符号链接，停止发布'; exit 1
fi
previous=""
if [ -L "$base/current" ]; then previous=$(readlink -f "$base/current"); fi
printf 'previous=%s\n' "$previous"
ln -s "$dest" "$base/.next-$release"
mv -Tf "$base/.next-$release" "$base/current"
readlink -f "$base/current"
```

## 5. 验收与回滚

使用实际站点地址（子路径保留末尾斜杠）检查。若有 CDN，确保入口和未带版本号的资源已更新。

```sh
printf '站点 URL: '; read -r url
for f in index.html data/campaign.json terrain/fabdem-core.bin assets/fabdem-core.webp vendor/Cesium/Cesium.js
do
  curl -fsSI "${url%/}/$f" | head -n 8
done
curl -fsS -r 0-127 -o /dev/null -w '%{http_code}\n' "${url%/}/assets/audio/narration-3m34s.mp3"
```

- 在浏览器网络面板确认入口、JS、Cesium Workers、地图、音频正常返回，无 404、MIME 或跨域报错。音频范围请求通常返回 206。
- 检查 4 阶段 23 步推演、15 场演示、S07 二郎滩沙盘、娄山关地形、旁白开关与倍速，退出后应回到原步骤。使用支持 WebGL 和 DecompressionStream 的现代浏览器。
- 白屏先查入口路径、JS 类型和 WebGL。地图空白先查 terrain/catalog.json、二进制文件摘要、响应头和缓存。SSH 认证失败请联系运维核对账号或密钥，端口不可达则先核对网络访问策略。
- 验收失败时保留失败版本用于排查，切换回记录的上一版本。首次上线没有旧版本时由运维撤销新增入口。回滚后重复验收。

```sh
set -eu
base=/srv/sidu
printf '上一版本的绝对路径: '; read -r previous
case "$previous" in "$base"/releases/sidu-*) ;; *) exit 1 ;; esac
test -s "$previous/index.html"
test -L "$base/current"
ln -s "$previous" "$base/.rollback-$$"
mv -Tf "$base/.rollback-$$" "$base/current"
readlink -f "$base/current"
```
