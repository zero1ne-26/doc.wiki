## 조직도

```mermaid
flowchart TB
    %% 상단
    A["'26년 제로원이그나이트<br/>전체 구성도"]

    %% 메인 팀
    A --> B
    A --> C
    A --> D
    A --> E

    %% 기획/디자인
    subgraph B["기획 / 디자인"]
        direction TB
        B1["성건우<br/><sub>비즈니스</sub>"]
        B2["이수엽<br/><sub>UX/UI 디자인</sub>"]
        B3["전형우<br/><sub>제조</sub>"]
        B4["허화영<br/><sub>UI 디자인</sub>"]
    end

    %% 로봇제어/비전
    subgraph C["로봇제어 / 비전"]
        direction LR

        subgraph C1["크리에이터 + HMG"]
            direction TB
            C11["선우찬<br/><sub>강화학습 / 제어</sub>"]
            C12["성우제<br/><sub>강화학습 / 제어</sub>"]
            C13["김태영<br/><sub>자율주행 / 제어 알고리즘</sub>"]
            C14["신승호<br/><sub>HW 제작 / 제어</sub>"]
        end

        subgraph C2["카이스트"]
            direction TB
            C21["서민규"]
            C22["김준홍"]
            C23["신경석"]
            C24["박긴혁"]
            C25["남동규"]
        end
    end

    %% 개발
    subgraph D["개발"]
        direction TB
        D1["김예찬<br/><sub>백엔드 + LLM</sub>"]
        D3["이준하<br/><sub>백엔드 + 프론트엔드</sub>"]
        D5["허동우<br/><sub>프론트엔드</sub>"]
        D2["정연재<br/><sub>인지 + 객체추적</sub>"]
        D4["문건희<br/><sub>객체추적</sub>"]
    end

    %% 커뮤니케이션
    subgraph E["커뮤니케이션"]
        direction TB
        E1["박선민"]
        E2["김영빈"]
        E3["강민서"]
        E4["박상은"]
        E5["이재용"]
    end

    %% 스타일
    classDef top fill:#111827,color:#ffffff,stroke:#111827,stroke-width:2px;
    classDef planning fill:#F3F4F6,color:#111827,stroke:#D1D5DB,stroke-width:1.5px;
    classDef robotics fill:#EEF2FF,color:#1E3A8A,stroke:#A5B4FC,stroke-width:1.5px;
    classDef dev fill:#EFF6FF,color:#1D4ED8,stroke:#93C5FD,stroke-width:1.5px;
    classDef comm fill:#F9FAFB,color:#374151,stroke:#D1D5DB,stroke-width:1.5px;
    classDef person fill:#FFFFFF,color:#111827,stroke:#D1D5DB,stroke-width:1px;
    classDef highlight fill:#F8FBFF,color:#0F172A,stroke:#60A5FA,stroke-width:2px;

    class A top;

    class B planning;
    class C robotics;
    class C1 robotics;
    class C2 robotics;
    class D dev;
    class E comm;

    class B1,B2,B3,B4 person;
    class C11,C12,C13,C14,C21,C22,C23,C24,C25 person;
    class E1,E2,E3,E4,E5 person;

    class D1,D2,D4 person;
    class D3,D5 highlight;
```
