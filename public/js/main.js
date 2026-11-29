document.addEventListener('DOMContentLoaded', () => {
  // 1. 우측 광고 배너 'X' 닫기 기능
  const closeAdBtn = document.getElementById('closeAdBtn');
  const rightAdBanner = document.getElementById('rightAdBanner');

  if (closeAdBtn && rightAdBanner) {
    closeAdBtn.addEventListener('click', () => {
      rightAdBanner.style.display = 'none';
    });
  }

  // 2. 삭제 확인 다이얼로그
  const confirmForms = document.querySelectorAll('form[data-confirm]');
  confirmForms.forEach((form) => {
    form.addEventListener('submit', (event) => {
      const message = form.getAttribute('data-confirm') || '정말 진행하시겠습니까?';
      if (!window.confirm(message)) {
        event.preventDefault();
      }
    });
  });

  // 3. 게시글 작성/수정 이미지 미리보기
  const imageInput = document.getElementById('image');
  const previewBox = document.getElementById('imagePreviewBox');
  const previewImg = document.getElementById('imagePreviewImg');

  if (imageInput && previewBox && previewImg) {
    imageInput.addEventListener('change', () => {
      const file = imageInput.files && imageInput.files[0];
      if (!file) {
        previewBox.classList.add('hidden');
        previewImg.src = '';
        return;
      }

      const reader = new FileReader();
      reader.onload = (e) => {
        previewImg.src = e.target.result;
        previewBox.classList.remove('hidden');
      };
      reader.readAsDataURL(file);
    });
  }
});
