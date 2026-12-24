// jsdom 은 canvas 를 선택 의존성으로 불러온다. 네이티브 빌드가 없는 환경에서도
// 시험이 돌도록 빈 모듈로 바꿔 둔다(이 시험들은 canvas 를 쓰지 않는다).
const canvasPath = require.resolve('canvas');
require.cache[canvasPath] = {
  id: canvasPath,
  filename: canvasPath,
  loaded: true,
  exports: {},
};

module.exports = require('jest-environment-jsdom').default;
