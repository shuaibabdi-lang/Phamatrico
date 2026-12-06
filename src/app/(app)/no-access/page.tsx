export default function NoAccess() {
  return (
    <div className="card card-pad mx-auto max-w-lg text-center">
      <h1 className="h1">No screens assigned</h1>
      <p className="mt-2 text-muted">
        Your role does not give you access to any screen yet. Ask an administrator to update your role or re-enable your account.
      </p>
    </div>
  );
}
