# Comment Image Viewer 한국어 가이드

**[VS Code에 설치하기](https://marketplace.visualstudio.com/items?itemName=Strangekim.comment-image-viewer)** · [English](../README.md)

코드를 수정하면서 참고할 화면이나 설계도를 보려면 `// @img ./cart.png`처럼 주석을 한 줄 추가하세요. VS Code가 주석 아래에 그림을 표시합니다. 미리보기를 펼쳐도 파일의 줄 번호는 그대로 유지되고, 그림 바로 아래에서 코드를 수정할 수 있습니다.

![VS Code에서 캡처한 장바구니 화면을 보며 합계 계산 오류를 고치는 모습](images/preview-ko.gif)

영상은 배포 전인 0.2.0 버전으로 촬영했습니다. 위 설치 링크에서는 현재 마켓플레이스에 배포된 버전을 받을 수 있습니다.

## 장바구니 예제 따라 하기

1. VS Code 1.99 이상에서 신뢰하는 로컬 폴더를 엽니다.
2. [장바구니 화면](images/cart.png)을 `cart.png`로 저장하고 같은 폴더에 `cart.js`를 만듭니다.
3. 캡처에는 24달러짜리 가방 두 개의 합계가 24달러로 잘못 표시돼 있습니다. 아래 코드를 붙여 넣어 수정된 계산식과 비교해 보세요.

```js
// @img ./cart.png 100%
const price = 24;
const qty = 2;
const total = price * qty;
```

수정된 식의 계산 결과는 48입니다. 캡처한 화면은 코드를 수정해도 그대로입니다. 미리보기 상단의 화살표를 누르면 그림을 접을 수 있습니다.

## 내 이미지 추가하기

- **스크린샷**을 복사해 저장된 파일의 빈 줄에 붙여 넣으세요. 텍스트도 함께 복사했다면 **Paste As… → Insert Image Comment**를 선택하세요.
- **프로젝트에 있는 이미지**는 빈 줄에 끌어다 놓고 **Insert Image Comment**를 선택하세요. 기존 파일을 가리키는 상대 경로가 들어갑니다.
- **경로를 직접 입력**할 때는 주석 한 줄을 따로 사용하세요. 경로는 소스 파일 기준이며 공백도 허용합니다. 팀에서 함께 보려면 이미지도 커밋하세요.

붙여넣기와 끌어 놓기는 신뢰하는 로컬 작업 폴더에서 동작합니다.

| 설정 | 사용법 |
| --- | --- |
| `commentImageViewer.pasteFolder` | 기본값은 소스 파일 옆의 `.images` 폴더입니다. 다른 하위 폴더를 지정하거나 `.`을 입력해 소스 파일과 같은 위치에 저장할 수 있습니다. |
| `commentImageViewer.promptForName` | 켜면 영상처럼 붙여 넣을 때 `cart` 등의 이름을 지정할 수 있습니다. 기본값은 꺼짐이며 PNG는 `image.png`, `image-2.png`처럼 저장됩니다. |
| `commentImageViewer.updateOnRename` | 기본값은 켜짐입니다. VS Code 탐색기에서 같은 작업 폴더 안의 이미지나 상위 폴더를 옮기거나 이름을 바꾸면 주석 경로도 바뀝니다. VS Code 밖에서 바꾼 경로는 갱신되지 않습니다. |

## 크기 조절과 이미지 편집

미리보기의 연필 아이콘을 누르세요. 또는 이미지 주석에 커서를 놓고 **F1 → Resize or Annotate Image**를 실행하세요.

- **크기만 바꾸려면** 이미지 편집기의 오른쪽 아래 모서리를 끌거나 배율을 입력한 뒤 **Apply**를 누르세요. 주석에 표시된 배율이 바뀝니다.
- **설명을 덧붙이려면** 사각형이나 화살표로 합계를 강조해 보세요. **Text**를 선택하고 이미지를 클릭하면 글을 쓸 수 있습니다. **Enter**로 입력을 마치고 **Apply**를 누르면 `cart-marked.png` 같은 새 파일이 생기고 해당 주석이 새 이미지를 가리킵니다. 원본은 그대로 보존됩니다.

## 이미지 파일 없이 흐름도 그리기

`@mermaid` 주석은 인터넷 연결 없이 다이어그램을 표시합니다.

```js
// @mermaid flowchart LR; Cart --> Checkout --> Paid
```

여러 줄을 쓸 때는 모든 줄을 주석으로 작성하고 마지막에 `@endmermaid`를 붙이세요.

```js
// @mermaid
// flowchart LR
// Cart --> Checkout
// Checkout -->|성공| Paid
// Checkout -->|실패| Retry
// @endmermaid
```

Mermaid의 흐름도, 시퀀스, 클래스, 상태, ER 다이어그램 문법을 일부 지원합니다. HTML, 링크, 동작 지정, 사용자 지정 스타일은 빼고 작성하세요. 다이어그램 하나에 최대 64줄, 4,096자를 쓸 수 있습니다. 흐름도와 상태도는 노드 40개, 연결선 64개까지 지원합니다. 오류가 나면 주석에 마우스를 올려 안내를 확인하세요.

## 필요할 때만 보기

설정에서 `commentImageViewer.mode`를 `hover`로 바꾸면 주석에 마우스를 올릴 때만 미리보기가 나타납니다. 기본값은 `inline`이며 미리보기를 끄려면 `off`를 선택하세요.

**F1**을 누르고 **Comment Image Viewer**를 검색하면 다음 명령을 사용할 수 있습니다.

| 명령 | 기능 |
| --- | --- |
| Resize or Annotate Image | 현재 주석의 이미지 편집기를 엽니다. |
| Toggle Image Previews | 현재 창의 미리보기를 모두 숨기거나 다시 표시합니다. |
| Open Image to the Side | 커서가 있는 주석의 원본 이미지를 옆 편집기에서 엽니다. |
| Refresh Image Previews | 이미지를 다시 읽고 찾지 못했던 경로도 재확인합니다. |

## 다른 언어에서 쓰기

```python
# @img ../images/data flow.png 75%
# ![흐름도](../images/data%20flow.png)
```

```html
<!-- @img ./layout.png -->
```

```css
/* @img ./button states.webp 80% */
```

JavaScript, TypeScript, Python, C++, Java 등 [지원 언어 목록](../README.md#comment-syntax)에서 주석 형식을 확인하세요. 기존 버전의 `// @img ./file.png 60%`도 그대로 쓸 수 있습니다.

## 이미지가 보이지 않는다면

- 경로에 마우스를 올려 안내를 확인하세요. 같은 작업 폴더 안의 이미지를 상대 경로로 지정해야 합니다. 단독으로 연 파일에서는 같은 폴더와 하위 폴더만 사용할 수 있습니다.
- 로컬 PNG, JPEG, GIF, WebP를 지원합니다. 파일 크기는 5 MiB 이하, 해상도는 3,200만 화소 이하여야 합니다. 편집 후 저장한 PNG에도 5 MiB 제한이 적용됩니다.
- 배율은 원본의 1~100%이며 생략하면 100%입니다. 최대 너비는 기본 420px이고 `commentImageViewer.maxWidth`에서 48~1200px로 바꿀 수 있습니다. 최대 높이는 280px입니다.
- 기본 모드는 VS Code의 댓글 기능을 사용합니다. 댓글 표시가 켜져 있는지 확인하세요. 한 파일에서 이미지와 다이어그램을 합해 처음 16개까지 펼쳐지며 5만 줄 또는 200만 자를 넘으면 마우스를 올릴 때만 표시됩니다.
- 경로를 자동으로 바꿀 때는 열려 있는 파일과 작업 폴더당 최대 3,000개의 소스 파일을 확인합니다. 큰 파일은 건너뛰며 일반적인 빌드 결과물과 의존성 폴더는 검색에서 제외합니다.

[문제 신고](https://github.com/Strangekim/comment-image-viewer/issues) · [변경 기록](../CHANGELOG.md)
