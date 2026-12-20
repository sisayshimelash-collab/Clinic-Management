// Later tasks append Payments (T-33) and Print queue (T-39).
// `current: true` items lead to the profile of the patient in the room, and are off when nobody is there.
export const NAV = {
  reception: [
    { group: 'Main', items: [{ icon: 'dash', label: 'Dashboard', href: '/reception' }] },
    {
      group: 'Work',
      items: [
        { icon: 'userplus', label: 'Register visit', href: '/reception#register' },
        { icon: 'list', label: "Today's queue", href: '/reception#queue' },
      ],
    },
  ],
  doctor: [
    { group: 'Main', items: [{ icon: 'dash', label: 'Dashboard', href: '/doctor' }] },
    {
      group: 'Patients',
      items: [
        { icon: 'stetho', label: 'Current patient', current: true },
        { icon: 'search', label: 'Find patient', href: '/doctor#find' },
      ],
    },
  ],
};

export const ROLE_LABEL = { reception: 'Reception', doctor: 'Doctor' };
