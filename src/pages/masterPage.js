// The code in this file will load on every page of your site

$w.onReady(function () {
    // Write your code here
});
import { getCurrentAccess } from 'backend/asrs.jsw';

function element(selector) {
  try {
    return $w(selector);
  } catch (error) {
    return null;
  }
}

function setVisible(selector, visible) {
  const selected = element(selector);
  if (!selected) return;
  if (visible) selected.show();
  else selected.hide();
}

$w.onReady(async function () {
  try {
    const access = await getCurrentAccess();
    setVisible('#staffMenuButton', Boolean(access.isStaffOrAdmin));
    setVisible('#memberLoginButton', !access.email);
  } catch (error) {
    setVisible('#staffMenuButton', false);
    setVisible('#memberLoginButton', true);
  }
});
