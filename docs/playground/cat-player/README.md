# 猫猫播放器 / Cat Player

[打开固定音源演示](https://samzebrado.github.io/SamZebrado/playground/cat-player/) · 默认 32 只猫 / 64 个不等宽频段，两项可独立调整。用 80–7600 Hz 的幅值做可视化，不是分离声部，也不是音高识别。

- cat-band.js 的 CatBandView.View 接收已有的 Web Audio AnalyserNode（可选数组），只读频谱。它不打开设备、不读文件、不访问网络。一个频段只分给一只爪；同一只爪管多个时用较强的一段显示，没分到的爪保持静止。
- demo.js 的 synth() 用滤波噪声合成通风测试声。公开演示的输入固定；没有录音、上传、麦克风或输入选择。想换音源可离线修改代码，把自有或已授权的音频接入自己的 analyser，不用改渲染模块。
- ../visualizer/ 把它作为五音盘／频率轴旁的第三种视图，保留原有播放方式。../slow-take/ 的跟唱视图可选择展开，复用当前伴奏或已共享音频的分析，不主动采集麦克风，不影响原录音。
- 需手动播放。跟随系统减少动态效果设置时停用按压位移，降低刷新频率；亮度仍会显示频段强弱。
- 本文件夹新代码采用 [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0)。代码、合成示例、程序化原创形象，不附原录音和歌谱。
