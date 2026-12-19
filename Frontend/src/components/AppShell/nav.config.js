// Later tasks append Payments (T-33), Print queue (T-39), Current patient and Find patient (T-28).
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
  doctor: [{ group: 'Main', items: [{ icon: 'dash', label: 'Dashboard', href: '/doctor' }] }],
};

export const ROLE_LABEL = { reception: 'Reception', doctor: 'Doctor' };
