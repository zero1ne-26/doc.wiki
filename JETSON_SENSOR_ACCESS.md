# Jetson 센서 원격 접속 — 대역폭 제약과 데이터 반출

> Jetson Orin에 붙은 LiDAR·카메라를 **원격에서 보거나 데이터를 가져올 때** 필요한 것.
> 접속 경로 자체는 [JETSON_SSH_ACCESS](JETSON_SSH_ACCESS)를 먼저 본다. 이 문서는 접속이 된다는 전제에서 시작한다.

---

## 0. 먼저 알아야 할 것 — 링크가 0.30 MB/s다

**이 문서의 거의 모든 내용이 이 숫자에서 나온다.**

```
10 MB 전송에 33.2초  →  약 0.30 MB/s (2.4 Mbps)
```

Jetson은 `ZER01NE_WIFI`(2.4 GHz)에 붙어 있고, 외부에서는 Tailscale로만 닿는다. 신호 자체는 멀쩡하다:

```
freq 2457 (2.4GHz)   signal −36 dBm   tx bitrate 52 Mbit/s
```

신호 −36 dBm은 아주 좋은 값인데 실효 처리량은 PHY의 5%다. 전파 문제가 아니라 **2.4 GHz 혼잡 또는 사무실 업링크 병목**이다. 5 GHz 대역이나 유선으로 옮기지 않는 한 이 제약은 그대로다.

센서가 만들어내는 양과 비교하면:

| 토픽 | 대역폭 | 링크 대비 |
|---|---|---|
| `/camera/color/image_raw` | 13.84 MB/s | **46배 초과** |
| `/livox/lidar` | 5.20 MB/s | **17배 초과** |
| `/camera/color/image_raw/compressed` | 1.49 MB/s | **5배 초과** |

즉 **어떤 센서 토픽도 원격에서 온전한 레이트로는 못 받는다.** 실시간으로 보려면 줄여야 하고, 전체 데이터가 필요하면 녹화 후 옮겨야 한다.

---

## 1. 현재 살아있는 토픽

Jetson에서 상시 도는 서비스가 발행한다 (`livox-driver`, `realsense`, `foxglove-bridge`, `mosquitto`).

| 토픽 | 타입 | 레이트 | 비고 |
|---|---|---|---|
| `/livox/lidar` | `PointCloud2` | 10 Hz | frame `livox_frame`, 19968 pts/msg |
| `/livox/imu` | `Imu` | — | |
| `/camera/color/image_raw` | `Image` | 14.9 Hz | 640×480 `rgb8` |
| `/camera/color/image_raw/compressed` | `CompressedImage` | 14.9 Hz | 640×480 JPEG q95 |
| `/camera/color/camera_info` | `CameraInfo` | 14.9 Hz | `plumb_bob` |
| `/camera/depth/image_rect_raw` | `Image` | 14.1 Hz | 640×480 `16UC1` |
| `/tf_static` | | | `map`·`livox_frame`·`camera_*` 전부 한 트리 (§1.1) |

`/livox/lidar`의 point field는 `x, y, z, intensity, tag, line, timestamp`.

### 1.1 LiDAR↔카메라 TF (2026-09-05 배포 완료)

`spot-extrinsic.service`가 `/tf_static`에 상시 발행한다. enabled 상태라 재부팅해도 유지된다. **포인트를 이미지에 투영할 수 있다.**

```
map --0-- livox_frame --calib-- camera_link --+-- camera_color_frame -- camera_color_optical_frame
                                              +-- camera_depth_frame -- camera_depth_optical_frame
```

`map -> livox_frame`은 전부 0인 자리표시자다 (`livox-driver.service`가 발행).

확인:

```bash
ros2 run tf2_ros tf2_echo livox_frame camera_color_optical_frame
# rpy -80.998 / 0.940 / -85.888 deg 가 나와야 정상
```

**정확도는 ±10 cm / ±2 deg다.** 이미지에서 사람이나 물체를 잡고 LiDAR로 거리를 읽는 coarse fusion 용도다. 먼 점을 픽셀에 cm 단위로 꽂는 용도가 아니다.

> ⚠️ **`livox_frame -> camera_color_optical_frame`을 직접 발행하지 않는다.** RealSense 드라이버가 이미 `camera_color_frame -> camera_color_optical_frame`을 발행하고 있어서, 저것을 또 쏘면 optical frame의 부모가 둘이 되고 TF 트리가 갈라진다. 캘리브 결과는 optical frame 기준으로 나오지만 드라이버 자체 TF와 합성해 **`camera_link` 기준으로 바꿔서** 올린다.

발행 중인 값과 원본 캘리브 값, 유도 과정, 출처 bag은 Jetson의 `~/spot_extrinsic.yaml`에 함께 적어두었다. Jetson에 붙는 에이전트용 요약은 `~/AGENTS.md`.

값을 다시 뽑는 절차는 §4.

---

## 2. Foxglove로 보기

Jetson에 `foxglove-bridge`가 `0.0.0.0:8765`로 상시 떠 있다. 다만 브릿지는 평문 `ws://`라 `https://app.foxglove.dev`에서 직접 연결하면 브라우저가 mixed content로 차단한다.

**SSH 터널로 우회한다.** 브라우저는 `localhost`를 secure로 취급하므로 차단되지 않는다.

```bash
# 터미널 1 — 터널 (작업 끝나면 Ctrl-C)
ssh -N -L 8765:127.0.0.1:8765 jetson-orin-spot
```

브라우저에서:

```
https://app.foxglove.dev/?ds=foxglove-websocket&ds.url=ws://localhost:8765
```

### 어떤 토픽을 볼 것인가

| 토픽 | 결과 |
|---|---|
| `/camera/color/image_raw` | ❌ 사실상 정지. 프레임이 0.92 MB라 3초에 한 장, 브릿지 송신 큐에 수 MB 적체 → 지연 폭증 |
| `/camera/color/image_raw/compressed` | ✅ 보인다. 15 Hz는 못 채우고 ~3 fps로 떨어지지만 화면은 나온다. **단 링크를 포화시킨다** |
| `/livox/lidar` | ✅ 보인다. 마찬가지로 대량 드랍 중이지만 포인트클라우드는 일부만 와도 그림이 그려져 티가 덜 난다 |

3D 패널 fixed frame은 `map`으로 둔다 (static TF가 그것뿐).

### ⚠️ 다른 작업과 겹칠 때

Foxglove가 켜져 있으면 **업링크를 통째로 먹는다.** 실측 사례 — bag 전송 중에 Foxglove가 raw 이미지를 구독하고 있었더니:

```
Foxglove 연결 중:  rsync 0.073 MB/s
Foxglove 끊은 후:  rsync 0.30 MB/s   (4배)
```

**데이터 반출·rsync·bag 전송 중에는 Foxglove를 끄는 게 맞다.** 850 MB 받을 때 10분 vs 40분 차이가 난다.

### 대역폭이 정말 아쉬우면 — 프리뷰 노드 패턴

토픽을 축소해서 새로 발행하는 작은 노드를 띄우는 방법이 있다. Jetson 안에서 resize + JPEG 하므로 링크에는 작은 것만 나간다.

```
/camera/color/image_raw  (로컬이라 공짜)
   → cv2 resize 424×240, imencode q50, 5 Hz로 간축
   → 12 KB/frame = 0.06 MB/s   (compressed 대비 25배 작음)
```

기존 서비스를 건드리지 않고 토픽만 추가하는 방식이라 안전하다. 상시 필요하지는 않아서 지금은 안 띄워놨다. 필요하면 만들어 쓰면 된다.

---

## 3. 데이터 반출 — 녹화 후 전송

실시간이 안 되면 **녹화해서 옮긴다.** 이건 시간만 쓰면 되므로 확실하다.

전송은 `rsync -az`를 쓴다. `rgb8` raw 이미지는 압축이 잘 먹어서 체감 차이가 크다 — 188 MB bag이 약 2분에 들어왔다 (비압축 추정 12분).

```bash
rsync -az --info=progress2 \
  jetson-orin-spot:/home/zer01ne-spot/calib_bags/<이름> ~/원하는경로/
```

---

## 4. LiDAR–카메라 캘리브레이션용 bag 녹화

[direct_visual_lidar_calibration](https://github.com/koide3/direct_visual_lidar_calibration) (koide3, MIT) 을 쓰기 위한 수집 절차다.

> **한 번 돌려서 결과를 이미 배포했다 (§1.1).** 여기부터는 값을 다시 뽑아야 할 때만 필요하다 — 센서를 다시 마운트했거나, ±10 cm보다 정확한 값이 필요할 때. 그냥 쓰려는 것뿐이면 `/tf_static`에 이미 나오고 있으니 이 절은 건너뛴다.

### 왜 스로틀이 필요한가

레퍼런스 데이터셋은 **이미지를 2 Hz로** 기록한다 (15.65초 bag에 points 157개, image 30개). 15 Hz로 뜨면 용량만 7배가 되고 이득이 없다. `topic_tools`가 Jetson에 설치되어 있지 않아 스로틀 노드를 따로 띄운다.

### 준비된 스크립트

Jetson에 이미 올려둔 것:

```
~/calib_throttle.py    /camera/color/image_raw 15Hz → /calib/image 2Hz
                       + /calib/camera_info 를 이미지와 같은 스탬프로 동기 발행
~/record_calib.sh      스로틀 켜고 → 녹화 → 끄고 → 결과 출력
```

### 사용법

```bash
ssh jetson-orin-spot '~/record_calib.sh <지점명> 30'
rsync -az jetson-orin-spot:/home/zer01ne-spot/calib_bags/<지점명> ~/원하는경로/
```

한 지점 30초 기준 약 190 MB, 전송 약 2분이다.

기록되는 토픽은 셋뿐이다. `preprocess -a`(자동 토픽 선택)가 **bag마다 image/camera_info/points 각 1개**를 요구하기 때문이다.

```
/calib/image        sensor_msgs/Image        ~2 Hz
/calib/camera_info  sensor_msgs/CameraInfo   ~2 Hz
/livox/lidar        PointCloud2              10 Hz
```

### 수집 조건

- **Spot 정지 상태**로 5~8지점. MID-360은 non-repetitive scan이라 정지 누적이 정답이다 (`preprocess -d` 불필요)
- 지점마다 **yaw 30~40°씩 변화**를 준다. 회전 관측성이 없으면 해가 국소 최적에 빠진다
- **유리·모니터·광택 바닥을 피한다.** 텍스처 있는 벽과 직교 엣지(문틀, 기둥, 박스)가 있는 곳
- 최소 1지점만으로도 계산은 되지만(single-shot 지원), 정확도를 위해 여러 지점을 권장한다

### IMU는 넣지 않는다

`direct_visual_lidar_calibration`의 preprocess는 IMU를 읽지 않는다. `/camera/imu`는 롤링셔터 분석용으로 목적이 다르니 별도 bag에 담는다.

### 초기값은 수동으로

자동 초기값 추정은 SuperGlue를 쓰는데 **상용 이용이 금지**되어 있다. `initial_guess_manual`을 써야 하고, 이건 GUI(Iridescence)가 필요하므로 headless인 Jetson이 아니라 **작업자 PC에서 돌린다.** 대응점을 3점 이상 클릭하는 방식이다.

로컬 설치는 GTSAM·Ceres·Iridescence 빌드가 필요해서 오래 걸린다. 공식 도커 이미지(`koide3/direct_visual_lidar_calibration`)를 쓰는 편이 빠르다.

---

## 5. 알려진 문제

### `compressed_image_transport` OpenCV 충돌 (2026-08-29 해결)

**증상** — `/camera/color/image_raw/compressed`가 빈 메시지(`data: []`)만 발행하고, 구독자가 붙을 때마다 realsense 로그에 에러가 쏟아졌다.

```
[CompressedPublisher]: OpenCV(4.8.0) alloc.cpp:73:
(-4:Insufficient memory) Failed to allocate 323193268964880 bytes
```

**원인** — 한 프로세스에 OpenCV 두 버전이 동시에 로드되고 있었다.

```
librealsense2_camera.so (ros2_ws 로컬 빌드)  → libopencv_core.so.408   (JetPack 4.8.0)
cv_bridge, compressed_image_transport (apt)  → libopencv_core.so.4.5d  (Ubuntu 4.5.4)
```

realsense가 먼저 로드되므로 `cv::imencode` 심볼이 4.8.0으로 해석되는데, 플러그인은 4.5.4 헤더 기준으로 컴파일되어 있다. `cv::Mat` 레이아웃이 달라 쓰레기 크기를 읽고 할당에 실패한다.

**조치** — `cv_bridge`와 `compressed_image_transport`를 **설치된 apt 버전과 동일한 태그**로 소스를 받아 OpenCV 4.8.0으로 재빌드하고 오버레이에 올렸다. `/opt/ros` 원본은 건드리지 않았다.

```bash
cd ~/ros2_ws/src
git clone --branch humble https://github.com/ros-perception/vision_opencv.git
git clone --branch humble https://github.com/ros-perception/image_transport_plugins.git
cd vision_opencv && git checkout 3.2.1              # apt cv_bridge 3.2.1 과 일치
cd ../image_transport_plugins && git checkout 2.5.5  # apt 2.5.5 와 일치

cd ~/ros2_ws
colcon build --packages-select cv_bridge compressed_image_transport \
  --cmake-args -DCMAKE_BUILD_TYPE=Release -DOpenCV_DIR=/usr/lib/cmake/opencv4
sudo systemctl restart realsense
```

`svc_realsense.sh`가 이미 `~/ros2_ws/install/setup.bash`를 source하므로 재시작만으로 적용된다.

원복이 필요하면 `~/ros2_ws/install/{cv_bridge,compressed_image_transport}`를 지우고 realsense를 재시작한다.

> **ros2_ws에서 다른 패키지를 새로 빌드할 때 같은 함정에 빠질 수 있다.** apt로 깔린 ROS 바이너리는 Ubuntu OpenCV 4.5.4 기준이고, 이 장비의 dev 헤더는 JetPack 4.8.0이다. OpenCV를 쓰는 노드를 로컬 빌드하면 둘이 섞인다.

### `jpeg_quality` 파라미터가 반영되지 않음 (미해결)

`camera.color.image_raw.jpeg_quality`를 바꿔도 출력 크기가 그대로다.

```
param 95 → 99465 B
param 40 → 97989 B
param 30 → 100386 B    (구독을 끊었다 다시 붙여도 동일)
```

같은 프레임을 Jetson에서 cv2로 직접 인코딩하면 q95 95.6 KB / q50 22.6 KB / q10 9.6 KB가 나온다. 즉 **플러그인이 항상 q95로 인코딩**하고 파라미터는 선언만 되어 있다. `compressed_image_transport` 2.5.5 자체 문제로 보인다.

원격 대역폭을 줄이려면 이 파라미터에 기대지 말고 §2의 프리뷰 노드 방식을 쓴다.

---

## 6. 참고 — SPOT 본체와 센서는 별개다

LiDAR와 카메라는 **Jetson에 직결**되어 있어서 SPOT 로봇 본체가 꺼져 있어도 정상 동작한다. 실제로 로봇이 18시간 넘게 응답 없는 상태에서도 두 센서는 정상 발행 중이었다.

로봇 본체 연결이 끊기면 이렇게 보인다:

```
spot-state-ro 로그:  ProxyConnectionError: The proxy on the robot could not be reached.
ip neigh dev eno1:   192.168.77.72  INCOMPLETE      ← ARP 응답 없음
```

`INCOMPLETE`는 로봇이 L2에서 아예 안 보인다는 뜻이다. 소프트웨어가 아니라 **전원 또는 이더넷 연결**을 확인해야 한다. 서브넷은 `192.168.77.x`이고 Jetson이 `eno1`에서 DHCP 서버(`spot-dhcp`) 역할을 한다.
