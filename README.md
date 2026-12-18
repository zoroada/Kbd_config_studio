# ZoroKB 键盘配置工坊

## 使用流程

填写键盘名称（仅英文字母和数字），选择主控及封装，选择机械或静电容键盘。
机械键盘选择 GPIO / 74HC595 扫描及高低电平；设置 ROW、COL 数量，再在芯片图上分配引脚。
5 行对应 ROW0～ROW4，不产生 ROW5。引脚始终保留原 GPIO 名称，分配功能直接显示在图上。

## 六种封装

| 主控 | 封装 |
| --- | --- |
| nRF54LM20A | QFN52 QGAA、CSP61 CAAA、CSP98 PAAA |
| nRF52833 | aQFN73 QIAA、QFN40 QDAA |
| nRF52840 | aQFN73 QIAA |

数据基于 Nordic 官方产品规格，不将 GPIO 编号当作物理管脚/球位编号。
CSP 显示真实二维球位；aQFN73 显示实际交错外围球位；QFN 显示四边管脚。

## 扫描配置

- GPIO 机械：ROW0～ROW(N-1)、COL0～COL(M-1)，低电平生成 ROW_IN。
- 595 机械：ROW、595_DATA / 595_CLOCK / 595_LATCH；COL 可在键盘类型下方选择 595 芯片及 Q0～Q7 输出，显示物理引脚编号；映射写入配置和扫描驱动。
  高电平使用 HC595D_ENABLE，低电平使用 HC595_ONLY_ENABLE。驱动最多 8 行。
  NRF54 使用 SPIM20，DATA / CLOCK 限定为 P1 或 P3；随包生成 matrix_595.c。
  keyboard.cmake 延迟替换项目原矩阵源，保留其他驱动，原项目文件不被网页修改。
- 静电容：ROW、DISCHARGE、EC_ADC、MUX_SEL0～2、MUX_EN0…。
  键盘类型下方自动展开 4051 列映射，每组 8 列对应一颗 4051（MUX_EN），可选择 CH0～CH7 并显示物理引脚编号；生成通道大小和映射数组。
  EC_ADC 只能选择支持 AIN 的管脚，并生成 ANALOG_ADC_PIN / ANALOG_NUM_PIN。
  触发/校准参数继承 Soap40EC；NRF54 采样时间采用 Zero65 示例的数值 39。
  持久化存储大小为 9 + 2 × ROW × COL，与项目 PACKED 结构一致。

电量 BAT_ADC 与扫描 EC_ADC 分别配置，重复 GPIO 和外部晶振占用会阻止导出。

## 输出

ZIP 包含 keyboard/<name> 和 boards/zorokb/<name>。
Vial 定义头文件由原项目 python/vial_generate_definition.py 在构建时生成。
NRF54 生成独立的 `cpuapp` qualifier 板级配置，使用 qualified DTS、YAML 和 defconfig 文件名；当前只输出安全域键盘应用目标：

```sh
west build -b MyKeyboard/nrf54lm20a/cpuapp -- -DBOARD_ROOT=.
```

NRF52 使用对应新板名，例如 `python3 build.py MyKeyboard`。

网页只生成配置，不运行 NCS 编译。生成的 595 驱动面向项目使用的当前 nrfx 接口；
完整 NCS 构建、SDK版本适配及实板验证仍需在开发环境中完成。

## 本地运行与验证

```sh
python3 -m http.server 8765 --directory dist
node tests/generator.cjs
```

生成器测试覆盖六种封装 × 五种扫描组合（30 组），检查物理管脚、ADC、名称限制、
静电容数组/存储大小、595 实例、SoC 标识和手动编辑保存。
已额外验证 ZIP CRC、生成键位的 C 语法以及 CMake 延迟源替换逻辑；不代表完整固件编译通过。

## 参考

服务流程：https://github.com/Zoroada-xu/nrfkbd_server

官方引脚表：
- https://docs.nordicsemi.com/r/bundle/ps_nrf54lm20a/page/chapters/pin.html-qfn52
- https://docs.nordicsemi.com/r/bundle/ps_nrf54lm20a/page/chapters/pin.html-csp61
- https://docs.nordicsemi.com/r/bundle/ps_nrf54lm20a/page/chapters/pin.html-csp98
- https://docs.nordicsemi.com/r/bundle/ps_nrf52833/page/pin.html
- https://docs.nordicsemi.com/r/bundle/ps_nrf52840/page/pin.html

## KLE 可视化编辑

导入完整 KLE 数组、Raw Data 片段或 Vial layouts.keymap。保留键宽、键高、偏移、旋转及第二轮廓。
标签首行若为 `row,col`，会保留其矩阵坐标；否则按物理行的按键顺序初始化点位。
点击键帽可编辑宽度、高度、X/Y、ROW/COL 和默认键码，支持撤销与保持本行按键间距。
修改后的尺寸、位置、点位进入 vial.json；键码按新的矩阵坐标进入 keymap.c。
越界和重复矩阵点位会阻止生成，Vial 多布局的不同选项坐标例外保留。

非 AIN GPIO 不显示 BAT_ADC、EC_ADC，分配和生成阶段均再次校验 ADC 能力。

KLE 验证：`node tests/layout.cjs`。

## RGB 与右侧扩展栏

右侧集中显示 RGB、USB PID、Vial 层数、电量 ADC、Caps Lock 灯、静电容增益与 KLE 导入。
RGB 支持 WS2812 / WS2812B，可选底灯或按键轴灯，数量 1～255、亮度 0～255、开机亮灯状态。
数据脚 RGB_DATA 和电源脚 RGB_PWR 可通过芯片图分配，也会参与 GPIO 冲突校验。
PMOS 输出 RGB_M_PWR_PIN（低电平开启），NMOS 输出 RGB_M_PWR_PIN_REVERSE（高电平开启）；直接供电不生成 MOS 宏。
NRF54 RGB 数据使用 P1 / P3 与 SPIM21，避免与 595 的 SPIM20 重复。
RGB 启用时生成 keymap_rgb.c 和 ws2812_generated.c，由 CMake 延迟替换 RGB 驱动源，并启用 VialRGB。
底灯使用 UNDERGLOW 标志，轴灯按 KLE 顺序映射；实际 PCB 灯珠顺序不同可编辑生成映射文件。
完整 NCS 编译和实际灯光、电源电路尚未验证。
# Kbd_config_studio
