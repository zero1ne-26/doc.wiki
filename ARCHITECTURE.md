# 시스템 아키텍처

## 전체 구성도

```mermaid
architecture-beta
    group infra(cloud)[Infra]

    service mqtt(server)[MQTT] in infra
    service oc(server)[OC-SERVER] in infra
    service db(database)[DB] in infra
    service ha(server)[HomeAssistant] in infra
    service frigate(server)[Frigate] in infra

    group edge(internet)[Edge]

    service tablet(server)[Tablet] in edge
    service spot(server)[SPOT] in edge
    service arm(server)[RobotArm] in edge

    tablet:R -- L:mqtt
    mqtt:R -- L:oc
    oc:B -- T:db
    oc:T -- B:ha
    ha:L -- R:frigate
    mqtt:B -- T:spot
    mqtt:B -- T:arm
```
