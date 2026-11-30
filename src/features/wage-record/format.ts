export const day = (at: number | Date) =>
  new Date(at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

export const dateTime = (at: number | Date) =>
  `${day(at)} ${new Date(at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
