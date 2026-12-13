import { hashPassword, requireSession } from '@/lib/server-auth'
import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

// PUT - Update user password
export async function PUT(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
  const auth = requireSession(request, ['admin'])
  if (auth instanceof NextResponse) return auth

    try {
        const { password, is_temporary = true } = await request.json()
        const userId = (await params).id

        if (!password) {
            return NextResponse.json(
                { error: 'Password is required' },
                { status: 400 }
            )
        }

        // Check if password exists
        const { data: existing } = await supabaseAdmin
            .from('user_passwords')
            .select('user_id')
            .eq('user_id', userId)
            .single()

        if (existing) {
            // Update existing password
            const { error } = await supabaseAdmin
                .from('user_passwords')
                .update({
                    password: hashPassword(password),
                    is_temporary,
                    created_at: new Date().toISOString()
                })
                .eq('user_id', userId)

            if (error) {
                console.error('Error updating password:', error)
                return NextResponse.json(
                    { error: error.message },
                    { status: 400 }
                )
            }
        } else {
            // Create new password
            const { error } = await supabaseAdmin
                .from('user_passwords')
                .insert([{
                    user_id: userId,
                    password: hashPassword(password),
                    is_temporary,
                    created_at: new Date().toISOString()
                }])

            if (error) {
                console.error('Error creating password:', error)
                return NextResponse.json(
                    { error: error.message },
                    { status: 400 }
                )
            }
        }

        return NextResponse.json({ success: true }, { status: 200 })
    } catch (error) {
        console.error('Unexpected error updating password:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}

// GET - Get user password
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
  const auth = requireSession(request, ['admin'])
  if (auth instanceof NextResponse) return auth

    try {
        const userId = (await params).id

        const { data: passwordData, error } = await supabaseAdmin
            .from('user_passwords')
            .select('*')
            .eq('user_id', userId)
            .single()

        if (error) {
            // No password found is not an error
            return NextResponse.json({ password: null }, { status: 200 })
        }

        // Nunca devolver la contraseña ni su hash: solo si existe y si es temporal.
        return NextResponse.json({
            password: {
                password: passwordData.is_temporary ? 'Asignada (temporal)' : 'Asignada',
                is_temporary: passwordData.is_temporary,
                created_at: passwordData.created_at,
            }
        }, { status: 200 })
    } catch (error) {
        console.error('Unexpected error fetching password:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
