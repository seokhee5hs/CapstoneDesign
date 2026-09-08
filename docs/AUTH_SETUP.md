# 카카오·이메일 로그인 및 수업 데이터 연결

## 구현 상태

인증은 Supabase Auth에 위임하며 앱은 비밀번호를 저장하지 않습니다. 카카오 OAuth(PKCE)와 이메일 로그인 링크를 제공합니다. API는 매 요청마다 Supabase `getUser(token)`으로 실제 인증 사용자와 확인된 이메일을 검증한 후 DB의 수업 등록 정보를 적용합니다. 클라이언트의 역할·사용자 ID는 권한 근거로 사용하지 않습니다.

학습 데이터는 Cloudflare D1, 인증 정보는 Supabase에서 관리합니다. 기존 Sites의 ChatGPT 접근 제한은 별도 계층입니다. 현재 사이트는 소유자 전용이며 카카오·이메일 사용자만으로 방문하게 하려면, 로그인·권한 테스트 후 별도로 사이트 접근 범위를 공개 로그인 페이지로 변경해야 합니다. 이 저장소 변경은 사이트 접근 범위를 변경하지 않습니다.

## 1. Supabase 프로젝트

1. Supabase 프로젝트를 준비합니다.
2. 프로젝트 URL과 **publishable key**를 확인합니다. `service_role` 또는 `sb_secret_...` 키를 브라우저 설정에 넣지 마세요.
3. Authentication → URL Configuration에서 Site URL 및 Redirect URL을 설정합니다.
   - Site URL: `https://capstone-practical-studio.metaoh.chatgpt.site`
   - Redirect URL: `https://capstone-practical-studio.metaoh.chatgpt.site/auth/callback`
   - 로컬 테스트: `http://localhost:3000/auth/callback`
4. Email 로그인을 활성화합니다. 현재 화면은 비밀번호나 OTP 코드 입력 대신 이메일 로그인 링크를 사용합니다. 링크는 요청한 브라우저에서 여세요.
5. 실제 30명에게 이메일을 보내기 전에 Custom SMTP와 발송 제한을 설정하세요. 기본 메일 발송 환경의 허용 수신자 및 제한 때문에 외부 수강생에게 전송되지 않을 수 있습니다. 아직 발송 테스트는 하지 않았습니다.

## 2. Kakao Developers

1. 카카오 앱을 준비하고 카카오 로그인을 활성화합니다.
2. Supabase의 Kakao Provider 화면에 표시되는 `https://PROJECT_REF.supabase.co/auth/v1/callback`을 카카오 Redirect URI로 등록합니다. 앱의 `/auth/callback`과 서로 다른 주소입니다.
3. 카카오 REST API Key 및 Client Secret을 **Supabase의 Kakao Provider 설정에만** 입력합니다. 저장소나 웹앱 소스에 넣지 않습니다.
4. 이 앱은 이메일 명단으로 수업 접근을 제한하므로 확인된 이메일이 필요합니다. `account_email` 동의 권한을 확인하세요. 카카오 앱의 이메일 동의 권한이 없거나 이메일을 제공하지 않는 계정은 이메일 로그인으로 안내됩니다.
5. 연결 후 `KAKAO_ENABLED=true`로 설정합니다. 실제 카카오 인증 및 이메일 동의 여부는 아직 검증하지 않았습니다.

## 3. 서버 환경 변수

`.env.example`은 값의 이름을 보여주는 템플릿입니다. 실제 값은 로컬의 무시되는 `.env` 또는 배포 환경의 비밀/환경 변수 관리에 입력하세요.

| 변수 | 용도 |
| --- | --- |
| SUPABASE_URL | 인증 프로젝트 URL |
| SUPABASE_PUBLISHABLE_KEY | 공개 가능 publishable key |
| BOOTSTRAP_TEACHER_EMAIL | 최초 담당 교수자의 확인된 이메일 |
| KAKAO_ENABLED | 카카오 설정 완료 시 true |

최초 교수자는 `BOOTSTRAP_TEACHER_EMAIL`과 일치하는 **확인된** Supabase 이메일로 로그인해야 합니다. 학생의 역할은 로그인 화면에서 선택할 수 없습니다. 학생 계정 등록을 통해 교수자 권한을 부여할 수 없습니다.

## 4. 학생 30명

- 교수자로 로그인한 후 학생 명단 관리에서 `이름,이메일`을 줄 단위로 등록합니다.
- 실제 수강생은 최대 30명이며 학생이 이메일 또는 카카오 계정으로 직접 로그인합니다. 명단 저장 시 인증 계정을 임의로 생성하거나 메일을 발송하지 않습니다.
- 이메일 계정과 카카오 계정이 수업에서 등록한 이메일과 일치해야 합니다. 서로 다른 인증 사용자 ID에 이미 연결된 명단을 자동으로 재연결하지 않습니다.
- `db/demo-students.ts`와 `data/demo-students.csv`는 가상 학습 자료 30명입니다. 비밀번호나 실제 인증 계정은 없습니다. 모두 `enabled=0`, `demo=1`로 실제 로그인이 거부됩니다.
- 교수자 화면의 가상 데이터 추가 버튼은 샘플 30명을 서버에 한 번만 넣습니다. 재실행 시 기존 샘플 작업을 덮어쓰지 않습니다.

## 5. 데이터와 권한

- 학생: 본인 학습 기록 조회·저장, 교수자가 명시적으로 공유한 피드백 조회
- 교수자: 학생 명단 등록, 학생 기록 읽기, 학생별 내부 검토 작성, 공유 피드백 게시
- 교수자 내부 메모와 AI 프롬프트는 학생 응답에 포함되지 않습니다. 공유 버튼은 `학생에게 공유할 피드백` 항목만 게시합니다.
- 수업은 단일 강좌로 구성됩니다. 다중 강좌/기관 분리는 별도 구현이 필요합니다.
- 저장은 버전 비교로 충돌을 감지합니다. 충돌 시 자동 덮어쓰기를 멈추고 현재 초안을 내보낸 뒤 다시 불러오도록 안내합니다.
- 이전 브라우저 전용 기록은 삭제하지 않지만 인증 계정에 자동 업로드하지 않습니다. 기존 버전에서 내보낸 후 필요한 내용을 본인 계정에 옮기세요. 공용 기기의 다른 사용자의 기록을 자동 귀속하지 않기 위한 동작입니다.

## 6. 검증과 배포

`npm test`, `npx tsc --noEmit`, `npm run build`를 실행합니다. 생성된 Drizzle 마이그레이션은 Sites 게시 때 적용됩니다. 데이터셋은 마이그레이션에 포함하지 않습니다.

외부 설정이 완료되기 전에는 로그인 버튼이 비활성화되고 준비 중 상태가 표시됩니다. 키 없이 실제 카카오·이메일 인증 성공을 보장하지 않습니다. 현재 운영 사이트를 로그인 준비 중 화면으로 교체하지 않도록, 인증 설정 완료 전에는 이 변경을 게시하지 마세요.

GitHub의 `CapstoneDesign`은 소스·CI 저장소이며 데이터베이스나 인증 서버가 아닙니다. GitHub push만으로 Sites 게시가 자동 실행되지는 않습니다. 현재 CI는 테스트·타입·빌드를 확인합니다.

## 공식 문서

- [카카오 로그인 설정](https://supabase.com/docs/guides/auth/social-login/auth-kakao)
- [이메일 로그인 링크](https://supabase.com/docs/guides/auth/auth-email-passwordless)
- [서버에서 getUser 검증](https://supabase.com/docs/reference/javascript/auth-getuser)
- [메일 발송 설정](https://supabase.com/docs/guides/auth/auth-smtp)
