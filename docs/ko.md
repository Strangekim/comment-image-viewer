# Comment Image Viewer 한국어 가이드

**[VS Code에 설치하기](https://marketplace.visualstudio.com/items?itemName=Strangekim.comment-image-viewer)** · [English](../README.md)

코드 옆에 설계도나 화면 캡처를 두고 싶을 때 `@img` 주석을 한 줄 추가하세요. VS Code가 주석 아래에 이미지를 표시할 공간을 만들고 그 아래로 코드를 밀어 줍니다. 소스 파일의 줄 수는 그대로 유지됩니다.

![이미지 주석을 추가하고 바로 아래에서 코드를 수정한 뒤, 크기를 바꾸고 미리보기를 끄고 켜는 모습](images/preview-ko.gif)

## 영상과 똑같이 해 보기

1. VS Code 1.99 이상에서 신뢰하는 로컬 폴더를 엽니다.
2. [샘플 파형 이미지](https://raw.githubusercontent.com/Strangekim/comment-image-viewer/e705fdd627527eeb32ada0972c3722c9b4bf8679/docs/images/echo.png)를 `echo.png`로 저장하고 같은 폴더에 `delay.js`를 만듭니다.
3. 아래 코드를 붙여 넣고 `100%`를 `65%`로 바꿔 보세요. 이미지가 작아진 만큼 아래 코드가 위로 올라옵니다.

```js
// @img ./echo.png 100%
const delayMs = 250;
const feedback = 0.45;
const mix = 0.35;
```

## 내 이미지 추가하기

- **스크린샷**을 복사한 뒤 저장된 소스 파일의 빈 줄에 붙여 넣으세요. 텍스트도 함께 복사됐다면 **다른 이름으로 붙여넣기(Paste As…) → Insert Image Comment**를 선택하세요. 소스 파일 옆에 새 이미지가 생깁니다.
- **프로젝트에 있는 이미지**는 빈 줄에 끌어다 놓고 **Insert Image Comment**를 선택하세요. 기존 파일을 가리키는 상대 경로가 들어갑니다.
- **직접 입력**할 때는 주석 한 줄을 따로 사용하세요. 경로는 소스 파일 기준이고 공백도 허용합니다. 팀에서 함께 보려면 이미지도 커밋하세요.

붙여넣기와 끌어 놓기는 신뢰하는 로컬 작업 폴더에서 동작합니다.

## 필요할 때만 보기

설정에서 `commentImageViewer.mode`를 `hover`로 바꾸면 주석 위에 마우스를 올릴 때만 이미지가 나타납니다. 기본값은 `inline`이며 미리보기를 끄려면 `off`를 선택하세요.

![파형 이미지가 주석 위에 마우스를 올릴 때만 표시되는 모습](images/hover.png)

**F1**을 누르고 **Comment Image Viewer**를 검색하면 다음 명령을 사용할 수 있습니다.

| 명령 | 기능 |
| --- | --- |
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

- 경로 위에 마우스를 올려 오류 메시지를 확인하세요. 현재 작업 폴더 안의 이미지에 상대 경로로 접근해야 합니다. 단독으로 연 파일에서는 같은 폴더와 하위 폴더만 사용할 수 있습니다.
- 로컬 PNG, JPEG, GIF, WebP를 지원합니다. 파일 크기는 5 MiB 이하, 해상도는 3,200만 화소 이하여야 합니다.
- 배율은 원본의 1~100%이며 생략하면 100%입니다. 최대 너비는 기본 420px이고 `commentImageViewer.maxWidth`에서 48~1200px로 바꿀 수 있습니다. 최대 높이는 280px입니다.
- 기본 모드는 VS Code의 댓글 기능을 사용합니다. 댓글 표시가 켜져 있는지 확인하세요. 한 파일에서 처음 16개 주석까지 펼쳐지며 5만 줄 또는 200만 자를 넘으면 마우스를 올릴 때만 표시됩니다.

[문제 신고](https://github.com/Strangekim/comment-image-viewer/issues) · [변경 기록](../CHANGELOG.md)
