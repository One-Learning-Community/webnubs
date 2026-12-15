<?php

namespace WebNubs\Laravel\Registry\Remote;

/** What installing a package would do to the widget of that name. */
enum Change: string
{
    /** No widget of that name is installed. */
    case New = 'new';

    /** Installed from this origin, at an older version. */
    case Update = 'update';

    /** Installed from this origin, at this version. */
    case Reinstall = 'reinstall';

    /** Installed from this origin, at a newer version. */
    case Downgrade = 'downgrade';

    /** Installed from another registry or package, or from a tarball or folder. Replacing it needs an explicit allow. */
    case OtherOrigin = 'other-origin';
}
