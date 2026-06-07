let member = null;
let error = null;

export function setCurrentMember(nextMember) {
  member = nextMember;
  error = null;
}

export function setCurrentMemberError(nextError) {
  error = nextError;
}

export const currentMember = {
  async getMember() {
    if (error) throw error;
    return member;
  },
};
