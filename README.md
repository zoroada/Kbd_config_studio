# ZoroKB 配置工坊

用户自行填写键盘名称、矩阵行列数和 GPIO 引脚，生成 `keyboard/<name>` 与 `boards/zorokb/<name>` 配置目录。

## 本地运行

在此目录执行 `python3 -m http.server 8765 --directory dist`，打开 http://localhost:8765/ 。无需安装前端依赖。

## 功能

- 自定义 nRF52833 QIAA / nRF52840 QIAA / nRF54LM20A QGAA 键盘。
- CubeMX 风格芯片引脚图：nRF52 为真实 aQFN73 球位，nRF54LM20A 为 QFN52 顶视图。
- 点击引脚分配矩阵、Caps Lock 灯与 ADC；区分可用、已分配、时钟、专用及冲突。
- 外部低频晶振 GPIO 自动预留；切换内部 RC 可释放。
- 普通 GPIO 行列矩阵、74HC595 列扫描；HC595 驱动最多 8 行，目前仅支持 nRF52。
- P0/P1/P2 引脚选择，自动转为 Nordic 整数编号，校验重复与 ADC 冲突。
- 自定义默认第 0 层键位、动态层数、USB PID、Caps Lock 灯、ADC 通道。
- 导入完整二维 KLE JSON，按每行按键顺序分配矩阵坐标，保留属性对象。
- 48 个已有键盘示例，源码编辑、单文件下载与 ZIP 导出。

## 输出与构建

ZIP 解压到现有固件项目根目录，执行 `python3 build.py <name>`。
`vial_generated_keyboard_definition.h` 由项目的 `python/vial_generate_definition.py` 在构建期间自动生成，不打包过期头文件。

板级分区和构建设置分别基于本地 CT40、Zoro64 与 lm20a 示例。自定义模式仅支持普通机械矩阵与 HC595，电容、分体、RGB 等专用配置通过示例模式修改。KLE 的逻辑接线按行顺序分配，可进一步编辑生成的布局文件。

此网页生成配置包，不运行 Nordic/Zephyr 编译服务。生成内容已验证文件结构、引脚校验、JSON 与 ZIP CRC；尚未进行完整固件编译和实板验证。

参考服务：https://github.com/Zoroada-xu/nrfkbd_server 。其旧版文件生成流程已适配当前项目，不直接复用旧版 Makefile 编译接口。

## NRF54 构建

nRF54LM20A 配置包保留 cpuapp、cpuflpr 和非安全域板级定义。键盘固件使用应用核，目标为 `<name>/nrf54lm20a/cpuapp`，例如：

```sh
west build -b MyKeyboard/nrf54lm20a/cpuapp -- -DBOARD_ROOT=.
```

新增的是 nRF54LM20A QGAA（QFN52）支持；nRF54L15、LM20B、不同 CSP 封装未混用其引脚图。

## 引脚数据来源

- nRF54LM20A QFN52：https://docs.nordicsemi.com/r/bundle/ps_nrf54lm20a/page/chapters/pin.html-qfn52
- nRF52833 QIAA：https://docs.nordicsemi.com/r/bundle/ps_nrf52833/page/pin.html
- nRF52840 QIAA：https://docs.nordicsemi.com/r/bundle/ps_nrf52840/page/pin.html

物理封装位置与 GPIO 编号分别保存，不以 GPIO 数字冒充物理脚号。
