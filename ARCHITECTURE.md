# 시스템 아키텍처

## 전체 구성도

```mermaid
architecture-beta
    group infra(cloud)[OC 인프라]

    service mqtt(server)[Mosquitto MQTT 브로커] in infra
    service oc(server)[OC-SERVER Orchestrator] in infra
    service db(database)[DB] in infra
    service ha(server)[Home Assistant] in infra
    service frigate(server)[Frigate CCTV] in infra

    group edge(internet)[현장 디바이스]

    service tablet(server)[태블릿] in edge
    service spot(server)[SPOT] in edge
    service arm(server)[로봇팔] in edge

    tablet:R -- L:mqtt
    mqtt:R -- L:oc
    oc:B -- T:db
    oc:T -- B:ha
    ha:L -- R:frigate
    mqtt:B -- T:spot
    mqtt:B -- T:arm
```
