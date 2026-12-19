import Icon from '../Icon/Icon.jsx';

export default function ConnectionBanner({ connected }) {
  if (connected !== false) return null;
  return (
    <div role="alert" className="flex items-center justify-center gap-2 bg-red-600 py-2 text-center text-sm text-white">
      <Icon name="wifioff" className="h-4 w-4" />
      Connection lost. Reconnecting… Actions are paused until it is back.
    </div>
  );
}
